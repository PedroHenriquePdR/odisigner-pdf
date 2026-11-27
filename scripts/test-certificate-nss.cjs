// Linux uses a private NSS database. The other backends are exercised only on disposable GitHub-hosted runners.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { X509Certificate } = require("node:crypto");
const { execFileSync, spawnSync } = require("node:child_process");
const { PDFDocument, PDFName, PDFDict, PDFArray, PDFHexString, PDFRawStream, degrees } = require("pdf-lib");
const { createCertificateService, runCertificateHelper } = require("../electron/certificate-signing.cjs");

const linux = process.platform === "linux";
const hostedRequested = process.env.ODISIGNER_TEST_SIGNING_IDENTITY === "1";
if (!linux && hostedRequested) assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted", "generated identities require a disposable runner");

const key = PDFName.of;
const placement = { pageNumber: 2, rect: [90, 110, 172, 340] };

function signatureData(field, finalPdf, revisionEnd) {
  const sig = field.acroField.dict.lookup(key("V"), PDFDict);
  const range = sig.lookup(key("ByteRange"), PDFArray).asArray().map(n => n.asNumber());
  assert.equal(range.length, 4);
  const [zero, start, end, remaining] = range;
  assert.equal(zero, 0);
  assert.equal(end + remaining, revisionEnd);
  assert.equal(finalPdf[start], 0x3c);
  assert.equal(finalPdf[end - 1], 0x3e);
  const padded = Buffer.from(sig.lookup(key("Contents"), PDFHexString).asBytes());
  assert.deepEqual(Buffer.from(finalPdf.toString("ascii", start + 1, end - 1), "hex"), padded);
  assert.equal(padded[0], 0x30);
  const lengthBytes = padded[1] & 0x7f;
  assert.ok((padded[1] & 0x80) && lengthBytes > 0 && lengthBytes <= 3);
  const size = 2 + lengthBytes + padded.readUIntBE(2, lengthBytes);
  assert.ok(size <= padded.length && padded.subarray(size).every(b => b === 0));
  return {
    cms: padded.subarray(0, size),
    covered: Buffer.concat([finalPdf.subarray(0, start), finalPdf.subarray(end, end + remaining)]),
  };
}

function checkWidget(field, pages, mark) {
  const [widget] = field.acroField.getWidgets();
  const rect = widget.dict.lookup(key("Rect"), PDFArray).asArray().map(n => n.asNumber());
  assert.deepEqual(rect, mark?.rect ?? [0, 0, 0, 0]);
  if (!mark) {
    assert.equal(widget.dict.has(key("AP")), false);
    return;
  }
  assert.equal(widget.dict.get(key("P")).toString(), pages[mark.pageNumber - 1].ref.toString());
  return Buffer.from(widget.dict.lookup(key("AP"), PDFDict).lookup(key("N"), PDFRawStream).getContents());
}

test("multiple signers retain their own verified CMS, signature fields and permitted revisions", { skip: !linux && !hostedRequested }, async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "odisigner-test-signature-"));
  const xdg = path.join(profile, "share"), db = path.join(xdg, "pki", "nssdb");
  const file = name => path.join(profile, name);
  const secret = "odisigner-local-test";
  fs.writeFileSync(file("password"), secret + "\n", { mode: 0o600 });
  const env = linux ? { ...process.env, HOME: profile, XDG_DATA_HOME: xdg } : process.env;
  const binary = path.resolve(__dirname, "..", "native-bin", process.platform === "win32" ? "odisigner-certsign.exe" : "odisigner-certsign");
  const run = (tool, args) => execFileSync(tool, args, { cwd: profile, env, stdio: "pipe" });
  const interop = (...args) => run(process.env.ODISIGNER_TEST_PYTHON || (process.platform === "win32" ? "python" : "python3"),
    [path.join(__dirname, "certificate-interop.py"), ...args]);
  const chain = file("odisigner-test.keychain-db");
  if (linux) {
    fs.mkdirSync(db, { mode: 0o700, recursive: true });
    run("certutil", ["-N", "-d", "sql:" + db, "-f", file("password")]);
  } else if (process.platform === "darwin") {
    const existing = [...run("security", ["list-keychains", "-d", "user"]).toString().matchAll(/"([^"]+)"/g)].map(match => match[1]);
    run("security", ["create-keychain", "-p", secret, chain]);
    run("security", ["unlock-keychain", "-p", secret, chain]);
    run("security", ["list-keychains", "-d", "user", "-s", chain, ...existing]);
  }

  const holders = { external: "External PDF Signer", second: "Odisigner PDF A1 Test", third: "Odisigner PDF Third Signer" };
  const ids = {};
  for (const [label, holder] of Object.entries(holders)) {
    run("openssl", ["req", "-new", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=" + holder,
      "-addext", "basicConstraints=critical,CA:FALSE", "-addext", "keyUsage=critical,digitalSignature,nonRepudiation",
      "-addext", "subjectAltName=otherName:2.16.76.1.3.1;OCTETSTRING:010119901234567890900000000000000000000000000000000",
      "-addext", "certificatePolicies=2.16.76.1.2.1.99", "-keyout", label + ".key", "-out", label + ".pem"]);
    ids[label] = new X509Certificate(fs.readFileSync(file(label + ".pem"))).fingerprint256.replaceAll(":", "").toLowerCase();
    if (label === "external") continue;
    const p12 = file(label + ".p12");
    const pkcs12 = ["pkcs12", "-export", "-name", holder, "-out", p12, "-inkey", label + ".key", "-in", label + ".pem", "-passout", "file:password"];
    if (process.platform === "darwin") pkcs12.push("-keypbe", "PBE-SHA1-3DES", "-certpbe", "PBE-SHA1-3DES", "-macalg", "sha1");
    run("openssl", pkcs12);
    if (linux) run("pk12util", ["-i", p12, "-d", "sql:" + db, "-k", file("password"), "-w", file("password")]);
    else if (process.platform === "win32") run("certutil.exe", ["-user", "-f", "-p", secret, "-importPFX", "My", p12, "NoRoot"]);
    else run("security", ["import", p12, "-k", chain, "-P", secret, "-T", binary]);
  }
  assert.equal(new Set(Object.values(ids)).size, 3);

  const service = createCertificateService({
    run: (header, payload, signal) => runCertificateHelper(binary, header, payload, signal, env),
    confirm: async (name, cert) => name === "test.pdf" && [holders.second, holders.third].includes(cert.holder),
  });
  if (linux) assert.deepEqual(await service.list("incorrect"), { error: "password_required" });
  const result = await service.list(secret);
  assert.equal(result.error, undefined);
  if (linux) assert.equal(result.certificates.length, 2);
  for (const label of ["second", "third"]) {
    const identity = result.certificates.find(cert => cert.id === ids[label]);
    assert.equal(identity?.stampName, holders[label]);
    assert.deepEqual(identity.taxId, { type: "CPF", value: "123.456.789-09" });
  }
  async function sign(data, label, options) {
    const signed = await service.sign({ requestId: "store-e2e", id: ids[label], name: "test.pdf", password: secret, data, ...options });
    assert.ok(signed.bytes, JSON.stringify({ label, error: signed.error, cancelled: signed.cancelled }));
    const out = Buffer.from(signed.bytes);
    assert.ok(out.length > data.length);
    assert.ok(out.subarray(0, data.length).equals(data), "all prior PDF bytes are preserved");
    return out;
  }

  async function verifyRevisions(filename, finalPdf, expected) {
    fs.writeFileSync(file(filename), finalPdf);
    const parsed = await PDFDocument.load(finalPdf, { updateMetadata: false });
    const fields = parsed.getForm().getFields();
    assert.deepEqual(fields.map(f => f.getName()).sort(), expected.map(e => e.name).sort());
    for (const { name, signer, end, mark, previousWidget, tamperAfter } of expected) {
      const field = parsed.getForm().getField(name);
      assert.equal(field.constructor.name, "PDFSignature");
      const { cms, covered } = signatureData(field, finalPdf, end);
      fs.writeFileSync(file("cms.der"), cms);
      fs.writeFileSync(file("covered.pdf"), covered);
      const args = ["cms", "-verify", "-binary", "-inform", "DER", "-in", "cms.der", "-content", "covered.pdf",
        "-nointern", "-certfile", signer + ".pem", "-noverify", "-out", os.devNull];
      run("openssl", args);
      if (signer === "external") continue;
      if (previousWidget) {
        assert.equal(field.acroField.getWidgets()[0].dict.toString(), previousWidget);
        continue;
      }
      const appearance = checkWidget(field, parsed.getPages(), mark);
      if (tamperAfter !== undefined) {
        assert.ok(appearance.length > 8);
        const offset = covered.indexOf(appearance);
        assert.ok(offset >= tamperAfter);
        assert.equal(covered.indexOf(appearance, offset + 1), -1);
        covered[offset + Math.floor(appearance.length / 2)] ^= 1;
        fs.writeFileSync(file("covered.pdf"), covered);
        const tampered = spawnSync("openssl", args, { cwd: profile, env, encoding: "utf8" });
        assert.notEqual(tampered.status, 0);
        assert.match(tampered.stderr, /verification failure|verification error/i);
      }
    }
    interop("check", filename, String(expected.length));
  }

  const source = await PDFDocument.create();
  source.addPage([100, 150]).drawText("Odisigner PDF test");
  const page = source.addPage([420, 520]);
  page.setCropBox(20, 40, 380, 440);
  page.setRotation(degrees(90));
  const original = Buffer.from(await source.save());
  fs.writeFileSync(file("source-stream.pdf"), original);
  fs.writeFileSync(file("source-classic.pdf"), await source.save({ useObjectStreams: false }));
  interop("create");

  const external = fs.readFileSync(file("approval.pdf"));
  const second = await sign(external, "second", { placement });
  const third = await sign(second, "third");
  await verifyRevisions("three-signatures.pdf", third, [
    { name: "External signature", signer: "external", end: external.length },
    { name: "ICP-Brasil", signer: "second", end: second.length, mark: placement, tamperAfter: external.length },
    { name: "ICP-Brasil 2", signer: "third", end: third.length },
  ]);

  const certified = fs.readFileSync(file("certified.pdf"));
  const info = await service.inspect(certified, "inspect-reserved");
  assert.equal(info.signatureCount, 1);
  assert.equal(info.allowNewVisible, false);
  assert.equal(info.allowNewInvisible, true);
  assert.equal(info.fields.length, 1);
  const [reserved] = info.fields;
  assert.equal(reserved.name, "Reserved approval");
  assert.equal(reserved.allowVisibleStamp, true);
  assert.deepEqual({ pageNumber: reserved.pageNumber, rect: reserved.rect }, placement);
  const filled = await sign(certified, "second", { fieldId: reserved.id, placement });
  await verifyRevisions("certified-and-approved.pdf", filled, [
    { name: "External signature", signer: "external", end: certified.length },
    { name: reserved.name, signer: "second", end: filled.length, mark: placement },
  ]);

  const separate = fs.readFileSync(file("certified-separate.pdf"));
  const separateInfo = await service.inspect(separate, "inspect-separate");
  assert.equal(separateInfo.fields.length, 1);
  const [splitField] = separateInfo.fields;
  assert.equal(splitField.allowVisibleStamp, false);
  const refused = await service.sign({ requestId: "split-stamp", name: "test.pdf", id: ids.second, password: secret,
    data: separate, fieldId: splitField.id, placement });
  assert.deepEqual(refused, { error: "invalid_placement" });
  const splitInput = await PDFDocument.load(separate);
  const previousWidget = splitInput.getForm().getField(splitField.name).acroField.getWidgets()[0].dict.toString();
  const withoutMark = await sign(separate, "second", { fieldId: splitField.id });
  await verifyRevisions("certified-without-stamp.pdf", withoutMark, [
    { name: "External signature", signer: "external", end: separate.length },
    { name: splitField.name, signer: "second", end: withoutMark.length, previousWidget },
  ]);

  const first = await sign(original, "second", { placement });
  const later = await sign(first, "third");
  await verifyRevisions("odisigner-first.pdf", later, [
    { name: "ICP-Brasil", signer: "second", end: first.length, mark: placement },
    { name: "ICP-Brasil 2", signer: "third", end: later.length },
  ]);
});

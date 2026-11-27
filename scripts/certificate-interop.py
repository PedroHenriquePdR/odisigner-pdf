"""Independent producer and revision checker for test-certificate-nss.cjs."""

import sys

from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.pdf_utils.reader import PdfFileReader
from pyhanko.pdf_utils.xref import XRefSectionType
from pyhanko.sign import fields, signers
from pyhanko.sign.diff_analysis import DiffResult, ModificationLevel
from pyhanko.sign.validation.status import SignatureCoverageLevel


def make_external_pdfs():
    signer = signers.SimpleSigner.load("external.key", "external.pem")
    for filename in ["approval.pdf", "certified.pdf", "certified-separate.pdf"]:
        certify = filename != "approval.pdf"
        source_name = "source-classic.pdf" if certify else "source-stream.pdf"
        with open(source_name, "rb") as source, open(filename, "wb") as output:
            writer = IncrementalPdfFileWriter(source)
            if certify:
                fields.append_signature_field(writer, fields.SigFieldSpec(
                    "Reserved approval", on_page=1, box=(90, 110, 172, 340),
                    combine_annotation=filename == "certified.pdf",
                ))
            metadata = signers.PdfSignatureMetadata(
                field_name="External signature", certify=certify,
                docmdp_permissions=fields.MDPPerm.FILL_FORMS,
                subfilter=fields.SigSeedSubFilter.PADES,
            )
            signers.sign_pdf(writer, metadata, signer=signer, output=output)
        with open(filename, "rb") as generated:
            reader = PdfFileReader(generated)
            signature, = reader.embedded_signatures
            xref = reader.xrefs.get_xref_container_info(signature.signed_revision)
            if certify:
                assert xref.xref_section_type == XRefSectionType.STANDARD, xref
            else:
                assert xref.xref_section_type == XRefSectionType.STREAM, xref
                assert reader.get_object(xref.stream_ref)["/W"] == [1, 8, 2]


def check_revisions(filename, count):
    with open(filename, "rb") as source:
        signatures = PdfFileReader(source).embedded_signatures
        assert len(signatures) == count, (filename, len(signatures))
        for index, signature in enumerate(signatures):
            signature.compute_integrity_info()
            status = signature.summarise_integrity_info()
            latest = index == count - 1
            coverage = (SignatureCoverageLevel.ENTIRE_FILE if latest
                        else SignatureCoverageLevel.ENTIRE_REVISION)
            assert status["coverage"] == coverage, (signature.field_name, status)
            diff = status["diff_result"]
            assert isinstance(diff, DiffResult), (signature.field_name, diff)
            assert status["docmdp_ok"], (signature.field_name, diff)
            expected_changes = {later.field_name for later in signatures[index + 1:]}
            assert diff.changed_form_fields == expected_changes, (signature.field_name, diff)
            level = ModificationLevel.NONE if latest else ModificationLevel.FORM_FILLING
            assert diff.modification_level == level, (signature.field_name, diff)


if __name__ == "__main__":
    if sys.argv[1] == "create":
        make_external_pdfs()
    else:
        check_revisions(sys.argv[2], int(sys.argv[3]))

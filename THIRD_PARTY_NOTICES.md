# Créditos e licenças de terceiros

O Odisigner PDF deriva do Folio, cujo aviso de copyright está preservado na licença MIT. Os componentes abaixo são distribuídos sob suas respectivas licenças. Os textos que acompanham os arquivos do pdf.js estão em `pdfjs/`. As licenças do Electron e do Chromium ficam em `LICENSE.electron.txt` e `LICENSES.chromium.html` na instalação. As licenças de JavaScript e das fontes incluídas ficam em `licenses/THIRD_PARTY_LICENSES.md`. [Licença do projeto](LICENSE)

| Componente | Licença | Origem |
| --- | --- | --- |
| [pdf.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`) | Apache-2.0 | Mozilla Foundation |
| [Catálogo Fluent em português do Brasil do PDF.js 6.5.438](https://github.com/mozilla/pdf.js/blob/v6.5.438/l10n/pt-BR/viewer.ftl), incluído em `l10n/pt-BR.ftl` | MPL-2.0 | Comunidade de localização da Mozilla |
| [DejaVu Sans](https://dejavu-fonts.github.io/), [fontkit](https://github.com/Hopding/fontkit) e [bidi-js](https://github.com/lojjic/bidi-js) (edição em árabe) | Licenças de fontes Bitstream Vera e Arev, bibliotecas MIT | Colaboradores de DejaVu, fontkit e bidi-js |
| [EmbedPDF PDFium](https://github.com/embedpdf/embed-pdf-viewer/tree/main/packages/pdfium) e [pdf-lib](https://github.com/Hopding/pdf-lib) (edição de conteúdo) | Interfaces MIT, licenças do PDFium e dependências em `pdfjs/editor-licenses/` | Colaboradores de EmbedPDF, PDFium e pdf-lib |
| [Tesseract.js](https://github.com/naptha/tesseract.js), seu núcleo WebAssembly e os [modelos de reconhecimento](https://github.com/naptha/tessdata) | Apache-2.0, avisos das dependências do worker em `ocr/worker.min.js.LICENSE.txt` | Colaboradores do Tesseract.js e do Tesseract OCR |
| Decodificador JBIG2 do pdf.js, derivado do PDFium | BSD-3-Clause | The PDFium Authors |
| Decodificador OpenJPEG do pdf.js | BSD-2-Clause | Colaboradores do OpenJPEG |
| Gerenciamento de cores qcms no pdf.js | MIT | Mozilla Corporation, Marti Maria |
| Fontes padrão Foxit no pdf.js | BSD-3-Clause | The PDFium Authors |
| Fontes padrão Liberation no pdf.js | Licença Liberation, GPLv2 com exceção para fontes | Red Hat, Inc. |
| CMaps do pdf.js | BSD-3-Clause | Adobe Systems Incorporated |
| Perfil ICC do pdf.js | CC0-1.0 | |
| [Tesseract OCR](https://github.com/tesseract-ocr/tesseract), por meio de [tesseract.js](https://github.com/naptha/tesseract.js) e `tesseract.js-core` | Apache-2.0 | Autores do Tesseract OCR e colaboradores do tesseract.js |
| Dados de português e inglês do Tesseract (`@tesseract.js-data/por` e `@tesseract.js-data/eng`) | MIT para a integração, Apache-2.0 para os modelos `tessdata_best` | Colaboradores do tesseract.js e autores do Tesseract OCR |
| [pdf-lib](https://github.com/Hopding/pdf-lib) e dependências (`pako`, `@pdf-lib/standard-fonts`, `@pdf-lib/upng`, `tslib`) | MIT, Zlib, 0BSD | Colaboradores do pdf-lib, Nodeca (pako) e outros |
| [React](https://react.dev) e React DOM | MIT | Meta Platforms, Inc. e afiliadas |
| [react-markdown](https://github.com/remarkjs/react-markdown), [remark-math / rehype-katex](https://github.com/remarkjs/remark-math) e suas dependências de análise sintática do ecossistema unified | MIT e ISC | Colaboradores do unified |
| [KaTeX](https://github.com/KaTeX/KaTeX), incluindo as fontes | MIT | Khan Academy e outros colaboradores |
| [Electron](https://www.electronjs.org) | MIT | GitHub Inc., OpenJS Foundation e colaboradores |
| Chromium, incluído com o Electron | BSD-3-Clause e outras | The Chromium Authors |
| [electron-updater](https://github.com/electron-userland/electron-builder) e suas dependências | MIT, ISC, BlueOak-1.0.0, Python-2.0 | Colaboradores do electron-builder e outros |
| [mammoth](https://github.com/mwilliamson/mammoth.js) e suas dependências para conversão de Word | BSD-2-Clause, MIT, ISC, Zlib e Python-2.0. Para JSZip, MIT dentre MIT OR GPL-3.0-or-later | Michael Williamson e outros |
| [LibPDF](https://github.com/LibPDF-js/core), [xmldom](https://github.com/xmldom/xmldom) e suas dependências (preparação de PDFs para assinatura) | MIT, BSD-3-Clause, BlueOak-1.0.0, Zlib e 0BSD | Lucas Smith e colaboradores de cada biblioteca |
| [Go](https://go.dev), [go-certstore](https://github.com/sukujgrg/go-certstore), [smimesign](https://github.com/github/smimesign) e [pkcs11](https://github.com/miekg/pkcs11) (assinatura com certificados locais) | BSD-3-Clause e MIT | The Go Authors, os autores de go-certstore e smimesign, Miek Gieben e OASIS Open |

As licenças das bibliotecas JavaScript usadas para preparar a assinatura acompanham o aplicativo em
`licenses/certificate-pdf/`. As licenças e os avisos do executável de assinatura estão em `licenses/certsign-licenses.txt`.

O Odisigner PDF adapta a leitura de referências cruzadas da LibPDF 0.5.3 para aceitar posições codificadas em oito bytes com zeros à esquerda. A adaptação mantém o limite numérico da biblioteca.

O documento de demonstração em `public/sample.pdf` foi escrito para o Folio e adaptado para o Odisigner PDF sob a mesma licença MIT.

## Site do projeto

O site usa o CSS do Bootstrap 6.0.0-alpha.2 e uma seleção de glifos do Bootstrap Icons 1.13.2, ambos com licença MIT. A fonte DM Sans tem licença SIL Open Font License. O site serve esses arquivos junto com a página. [Licença do Bootstrap](docs/site-assets/bootstrap-license.txt) · [Licença do Bootstrap Icons](docs/site-assets/bootstrap-icons-license.txt) · [Licença da DM Sans](docs/site-assets/dm-sans-license.txt)

## remark-math and rehype-katex

(The MIT License)

Copyright (c) Junyoung Choi <fluke8259@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## fontkit

MIT License

Copyright (c) 2014-present Devon Govett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

// Pasa a texto la primera página de cada PDF de una carpeta (las facturas bajadas de ARCA), con PDFKit de macOS.
// Uso: swift scripts/migracion/pdf-a-texto.swift datos/facturas datos/facturas-texto
import Foundation
import PDFKit

let args = CommandLine.arguments
guard args.count == 3 else {
  print("Uso: swift pdf-a-texto.swift <carpeta con PDFs> <carpeta de salida>")
  exit(2)
}
let entrada = URL(fileURLWithPath: args[1])
let salida = URL(fileURLWithPath: args[2])
try FileManager.default.createDirectory(at: salida, withIntermediateDirectories: true)
let pdfs = try FileManager.default.contentsOfDirectory(at: entrada, includingPropertiesForKeys: nil)
  .filter { $0.pathExtension.lowercased() == "pdf" }
  .sorted { $0.lastPathComponent < $1.lastPathComponent }
var n = 0
for pdf in pdfs {
  guard let doc = PDFDocument(url: pdf), let pagina = doc.page(at: 0), let texto = pagina.string else {
    print("No pude leer \(pdf.lastPathComponent)")
    continue
  }
  let destino = salida.appendingPathComponent(pdf.deletingPathExtension().lastPathComponent + ".txt")
  try texto.write(to: destino, atomically: true, encoding: .utf8)
  n += 1
}
print("\(n) de \(pdfs.count) PDFs pasados a texto en \(salida.path)")

import JSZip from "jszip";
import * as XLSX from "xlsx";
import type { StudioAsset, BlueprintResult } from "./schema";
const xml = (s: string) =>
  s.replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c] ?? c,
  );
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns = "http://schemas.microsoft.com/office/visio/2012/main";
export function excelAsset(asset: StudioAsset) {
  const book = XLSX.utils.book_new();
  const bp = asset.blueprint;
  const sheets: [string, Record<string, string | number>[]][] = bp
    ? [
        ["Overview", [{ Overview: bp.overview }]],
        [
          "Steps",
          bp.steps.map((s, i) => ({
            Sequence: i + 1,
            Step: s.step,
            Actor: s.actor,
            Detail: s.detail,
          })),
        ],
        ["T-Codes", bp.tcodes.map((t) => ({ Code: t.code, Description: t.description }))],
        ["Master Data", bp.masterData.map((m) => ({ Element: m.element, Purpose: m.purpose }))],
        ["Validation", bp.validation.map((v) => ({ Criterion: v }))],
      ]
    : [["Code", asset.code.split("\n").map((line, i) => ({ Line: i + 1, Code: line }))]];
  for (const [name, data] of sheets) {
    const sheet = XLSX.utils.json_to_sheet(data);
    sheet["!cols"] = [{ wch: 20 }, { wch: 50 }, { wch: 30 }, { wch: 70 }];
    XLSX.utils.book_append_sheet(book, sheet, name);
  }
  return new Blob([XLSX.write(book, { type: "array", bookType: "xlsx" })], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
export async function visioAsset(bp: BlueprintResult) {
  const zip = new JSZip();
  const relNs = "http://schemas.openxmlformats.org/package/2006/relationships";
  const relBase = "http://schemas.microsoft.com/visio/2010/relationships";
  const nodes = bp.nodes.length
    ? bp.nodes
    : bp.steps.map((s, i) => ({ id: `n${i}`, label: s.step, kind: "process" as const }));
  if (!nodes.length) throw new Error("No flowchart nodes are available.");
  const height = Math.max(11, nodes.length * 1.5 + 2);
  const ids = new Map(nodes.map((n, i) => [n.id, i + 1]));
  const cells = (entries: [string, number | string][]) =>
    entries.map(([n, v]) => `<Cell N="${n}" V="${xml(String(v))}"/>`).join("");
  const shapes = nodes.map(
    (n, i) =>
      `<Shape ID="${i + 1}" NameU="${xml(n.id)}" Type="Shape">${cells([
        ["PinX", 4.25],
        ["PinY", height - 1.5 - i * 1.5],
        ["Width", 3.5],
        ["Height", 0.8],
        ["LocPinX", 1.75],
        ["LocPinY", 0.4],
        ["LineColor", "#00A0B0"],
        ["FillForegnd", "#F0F8FA"],
      ])}<Section N="Geometry" IX="0"><Row T="MoveTo" IX="1">${cells([
        ["X", 0],
        ["Y", 0],
      ])}</Row><Row T="LineTo" IX="2">${cells([
        ["X", 3.5],
        ["Y", 0],
      ])}</Row><Row T="LineTo" IX="3">${cells([
        ["X", 3.5],
        ["Y", 0.8],
      ])}</Row><Row T="LineTo" IX="4">${cells([
        ["X", 0],
        ["Y", 0.8],
      ])}</Row><Row T="LineTo" IX="5">${cells([
        ["X", 0],
        ["Y", 0],
      ])}</Row></Section><Text>${xml(n.label)}</Text></Shape>`,
  );
  const connections: string[] = [];
  const edges = bp.edges.length
    ? bp.edges
    : nodes.slice(1).map((n, i) => ({ from: nodes[i]?.id ?? "", to: n.id, label: "" }));
  edges.forEach((e, i) => {
    const from = ids.get(e.from);
    const to = ids.get(e.to);
    if (!from || !to) throw new Error("Flowchart has an invalid connection.");
    const id = nodes.length + i + 1;
    const y1 = height - 1.9 - (from - 1) * 1.5;
    const y2 = height - 1.1 - (to - 1) * 1.5;
    shapes.push(
      `<Shape ID="${id}" NameU="Connector.${id}" Type="Shape">${cells([
        ["OneD", 1],
        ["BeginX", 4.25],
        ["BeginY", y1],
        ["EndX", 4.25],
        ["EndY", y2],
        ["PinX", 4.25],
        ["PinY", (y1 + y2) / 2],
        ["Width", 0],
        ["Height", y2 - y1],
        ["EndArrow", 4],
      ])}<Section N="Geometry" IX="0"><Cell N="NoFill" V="1"/><Row T="MoveTo" IX="1">${cells([
        ["X", 0],
        ["Y", 0],
      ])}</Row><Row T="LineTo" IX="2">${cells([
        ["X", 0],
        ["Y", y2 - y1],
      ])}</Row></Section><Text>${xml(e.label)}</Text></Shape>`,
    );
    connections.push(
      `<Connect FromSheet="${id}" FromCell="BeginX" FromPart="9" ToSheet="${from}" ToCell="PinX" ToPart="3"/><Connect FromSheet="${id}" FromCell="EndX" FromPart="12" ToSheet="${to}" ToCell="PinX" ToPart="3"/>`,
    );
  });
  zip.file(
    "[Content_Types].xml",
    `${header}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/visio/document.xml" ContentType="application/vnd.ms-visio.drawing.main+xml"/><Override PartName="/visio/pages/pages.xml" ContentType="application/vnd.ms-visio.pages+xml"/><Override PartName="/visio/pages/page1.xml" ContentType="application/vnd.ms-visio.page+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `${header}<Relationships xmlns="${relNs}"><Relationship Id="rId1" Type="${relBase}/document" Target="visio/document.xml"/></Relationships>`,
  );
  zip.file(
    "visio/document.xml",
    `${header}<VisioDocument xmlns="${ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><DocumentSettings/><Colors/><FaceNames/><StyleSheets/></VisioDocument>`,
  );
  zip.file(
    "visio/_rels/document.xml.rels",
    `${header}<Relationships xmlns="${relNs}"><Relationship Id="rId1" Type="${relBase}/pages" Target="pages/pages.xml"/></Relationships>`,
  );
  zip.file(
    "visio/pages/pages.xml",
    `${header}<Pages xmlns="${ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><Page ID="0" NameU="Process" Name="Process"><PageSheet>${cells(
      [
        ["PageWidth", 8.5],
        ["PageHeight", height],
      ],
    )}</PageSheet><Rel r:id="rId1"/></Page></Pages>`,
  );
  zip.file(
    "visio/pages/_rels/pages.xml.rels",
    `${header}<Relationships xmlns="${relNs}"><Relationship Id="rId1" Type="${relBase}/page" Target="page1.xml"/></Relationships>`,
  );
  zip.file(
    "visio/pages/page1.xml",
    `${header}<PageContents xmlns="${ns}"><Shapes>${shapes.join("")}</Shapes><Connects>${connections.join("")}</Connects></PageContents>`,
  );
  return new Blob([await zip.generateAsync({ type: "arraybuffer" })], {
    type: "application/vnd.ms-visio.drawing",
  });
}

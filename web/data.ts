import Excel from "exceljs";
import Papa from "papaparse";
export type User = {
  login: string;
  title: string;
  manager: boolean;
  ai: boolean;
};
export type Item = {
  id: string;
  title: string;
  creator: string;
  created: number;
};
export type Bill = {
  vkn: string;
  no: string;
  total: string;
  base: string;
  rate: string;
  vat: string;
};
export type Row = {
  vkn: string;
  no: string;
  left: number;
  right: number;
  a: number;
  b: number;
  flags: string[];
  ledger: Bill[];
  partner: Bill[];
};
export type Report = {
  rows: Row[];
  counts: Record<string, number>;
  net: number;
  absolute: number;
};
export const money = (v: number) =>
  (v / 100).toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export async function api<T>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  const file = body instanceof FormData;
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      "X-AuditFlow": "1",
      ...(file ? {} : { "Content-Type": "application/json" }),
    },
    body: file ? body : JSON.stringify(body),
    cache: "no-store",
  });
  const value = await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401 && path !== "me") location.reload();
    throw Error(
      value?.message ||
        "İşlem tamamlanamadı. Dosyayı veya oturumunu kontrol et.",
    );
  }
  return value;
}
const header = ["VKN", "Fatura No", "Tutar", "Matrah", "Oran", "KDV"];
export async function parse(f: File): Promise<Bill[]> {
  if (!f.size || f.size > 3000000)
    throw Error("En fazla 3 MB büyüklüğünde bir dosya seç.");
  let lines: string[][] = [];
  if (/\.xlsx$/i.test(f.name)) {
    const book = new Excel.Workbook();
    await book.xlsx.load(await f.arrayBuffer());
    if (book.worksheets.length !== 1)
      throw Error("Tek sayfalı Excel dosyası kullan.");
    book.worksheets[0].eachRow((row) => {
      const cells: string[] = [];
      row.eachCell((cell, n) => {
        if (n > 6 || typeof cell.value === "object")
          throw Error("En fazla 6 sütun kullan. Formülleri değere dönüştür.");
        cells[n - 1] = cell.text.trim();
      });
      lines.push(cells);
    });
  } else if (/\.pdf$/i.test(f.name)) {
    const fd = new FormData();
    fd.set("file", f);
    const text = await api<string[]>("pdf", fd);
    lines = text.map((t) => t.split(";").map((s) => s.trim()));
  } else {
    const csv = Papa.parse<string[]>(await f.text(), {
      delimiter: ";",
      skipEmptyLines: "greedy",
    });
    if (csv.errors.length) throw Error("CSV biçimi geçersiz.");
    lines = csv.data.map((r) => r.map((s) => s.trim()));
  }
  const first = lines.shift();
  if (
    !first ||
    ![3, 6].includes(first.length) ||
    first.join(";") !== header.slice(0, first.length).join(";")
  )
    throw Error(
      f.name +
        " · Başlıklar şablona uymuyor. PDF için metin tabanlı, noktalı virgüllü liste kullan.",
    );
  if (!lines.length || lines.length > 2000)
    throw Error("1–2.000 satır gerekli.");
  return lines.map((r, i) => {
    if (r.length > first.length)
      throw Error(f.name + " · Fazla sütun, satır " + (i + 2));
    const [vkn = "", no = "", total = "", base = "", rate = "", vat = ""] = r;
    return { vkn, no, total, base, rate, vat };
  });
}
export function sample() {
  const ledger = Array.from({ length: 48 }, (_, i) => ({
    vkn: String(1234567800 + (i % 9)),
    no: "AF2026" + String(i + 1).padStart(8, "0"),
    total: String((1000 + i * 125) * 1.2),
    base: String(1000 + i * 125),
    rate: "20",
    vat: String(200 + i * 25),
  }));
  const partner = structuredClone(ledger.slice(0, -2));
  partner[1].total = "950";
  partner[1].base = partner[1].rate = partner[1].vat = "";
  partner[7].vat = "370";
  partner[3].total = "3200";
  partner[3].base = partner[3].rate = partner[3].vat = "";
  partner.push({ ...ledger[2], no: "EK202600000001" });
  ledger.push({ ...ledger[9] });
  return { title: "Aralık 2026 · Örnek mutabakat", ledger, partner };
}
export async function excel(name: string, rows?: Row[]) {
  const book = new Excel.Workbook(),
    sheet = book.addWorksheet("AuditFlow");
  if (rows) {
    sheet.addRow([
      "VKN",
      "Fatura No",
      "Defter (TL)",
      "Karşı taraf (TL)",
      "Fark (TL)",
      "Durum",
      "Defter adedi",
      "Karşı adet",
    ]);
    for (const r of rows)
      sheet.addRow([
        r.vkn,
        r.no,
        r.a ? r.left / 100 : null,
        r.b ? r.right / 100 : null,
        (r.left - r.right) / 100,
        r.flags.join(", ") || "Eşleşti",
        r.a,
        r.b,
      ]);
    for (const n of [3, 4, 5]) sheet.getColumn(n).numFmt = "#,##0.00";
  } else {
    sheet.addRow(header);
    sheet.addRow(["0123456789", "ABC2026000000001", 1200, 1000, 20, 200]);
  }
  sheet.columns.forEach((c, i) => {
    c.width = i === 5 ? 42 : 21;
  });
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF133649" },
  };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
  a.download = name + ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

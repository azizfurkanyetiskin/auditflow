import { useState, useEffect } from "react";
import { api, money, Item } from "./data";
import Excel from "exceljs";
import Papa from "papaparse";
import { FileSpreadsheet, Printer, Trash2, Plus } from "lucide-react";

type Account = {
  closing: number;
  opening: number | null;
  debit: number | null;
  credit: number | null;
  calculated: number | null;
};
type Row = {
  code: string;
  ledger: Account | null;
  other: Account | null;
  difference: number | null;
  issues: string[];
};
type Report = {
  kind: string;
  date: string;
  rows: Row[];
  absolute: number;
  paired: number;
};
const show = (n?: number | null) => (n == null ? "—" : money(n));
function columns(statement: boolean) {
  return [
    "Hesap kodu",
    "Tarih",
    "Kapanış",
    "Açılış",
    ...(statement ? ["Giriş", "Çıkış"] : ["Borç", "Alacak"]),
  ];
}
async function read(file: File, statement: boolean) {
  if (!file.size || file.size > 3000000)
    throw Error("Her dosya en fazla 3 MB olmalı.");
  let rows: string[][] = [];
  if (/\.xlsx$/i.test(file.name)) {
    const book = new Excel.Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    if (book.worksheets.length !== 1) throw Error("Tek sayfalı Excel kullan.");
    book.worksheets[0].eachRow((row) => {
      const cells: string[] = [];
      row.eachCell((v, n) => {
        if (n > 6) throw Error("En fazla altı sütun kullan.");
        if (v.value instanceof Date && n === 2)
          cells[n - 1] = v.value.toISOString().slice(0, 10);
        else if (typeof v.value === "object")
          throw Error("Formülleri değere dönüştür.");
        else cells[n - 1] = v.text.trim();
      });
      rows.push(cells);
    });
  } else if (/\.csv$/i.test(file.name)) {
    const parsed = Papa.parse<string[]>(await file.text(), {
      delimiter: ";",
      skipEmptyLines: "greedy",
    });
    if (parsed.errors.length) throw Error("CSV okunamadı.");
    rows = parsed.data.map((r) => r.map((x) => x.trim()));
  } else throw Error("XLSX veya CSV seç.");
  const head = rows.shift();
  if (
    !head ||
    ![3, 6].includes(head.length) ||
    head.join(";") !== columns(statement).slice(0, head.length).join(";")
  )
    throw Error(file.name + " · Sütun başlıklarını şablonla karşılaştır.");
  return rows.map((r, i) => {
    if (r.length > head.length)
      throw Error(file.name + " · Fazla sütun, satır " + (i + 2));
    const [
      code = "",
      date = "",
      closing = "",
      opening = "",
      debit = "",
      credit = "",
    ] = r;
    return { code, date, closing, opening, debit, credit };
  });
}
async function exportBook(
  name: string,
  head: string[],
  rows: (string | number | null)[][],
) {
  const b = new Excel.Workbook(),
    s = b.addWorksheet("AuditFlow");
  s.addRow(head);
  s.addRows(rows);
  s.columns.forEach((c, n) => {
    c.width = n === head.length - 1 ? 40 : 21;
  });
  s.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  s.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF103848" },
  };
  s.views = [{ state: "frozen", ySplit: 1 }];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([await b.xlsx.writeBuffer()]));
  link.download = name + ".xlsx";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function examples(bank: boolean, other: boolean) {
  const d = "2026-11-30",
    p = bank ? "BNK" : "CAR";
  const rows = other
    ? [
        [1, 1200, 1000, 500, 300],
        [2, 940, 1000, 0, 60],
        [3, 0, 0, 0, 0],
        [5, 50, 50, 0, 0],
      ]
    : [
        [1, 1200, 1000, 500, 300],
        [2, 900, 1000, 0, 100],
        [3, 0, 0, 120, 110],
        [4, 100, 100, 0, 0],
      ];
  return rows.map(([n, c, o, a, b]) => [
    p + "-00" + n,
    d,
    ...(other && !bank ? [-c, -o, b, a] : [c, o, a, b]),
  ]);
}
export default function Balances({
  bank,
  manager,
}: {
  bank: boolean;
  manager: boolean;
}) {
  const kind = bank ? "bank" : "current",
    label = bank ? "Banka" : "Cari",
    other = bank ? "Banka" : "Karşı taraf";
  const [items, list] = useState<Item[]>([]),
    [active, choose] = useState<Item>(),
    [r, set] = useState<Report>(),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [filter, filterBy] = useState(false),
    [code, search] = useState("");
  async function work(task: () => Promise<void>) {
    wait(true);
    warn("");
    try {
      await task();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function refresh() {
    list(await api<Item[]>("balances?kind=" + kind));
  }
  useEffect(() => {
    work(refresh);
  }, []);
  async function open(i?: Item) {
    set(i ? await api<Report>("balances/" + i.id) : undefined);
    choose(i);
    filterBy(false);
    search("");
  }
  async function save(data: unknown) {
    const x = await api<Item>("balances", data);
    await refresh();
    await open(x);
  }
  const shown =
    r?.rows.filter(
      (x) =>
        (!filter || x.issues.length) &&
        x.code.includes(code.trim().toUpperCase()),
    ) || [];
  const count = r?.rows.filter((x) => x.issues.length).length;
  return (
    <>
      {busy && <p role="status">İşleniyor…</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {r && active ? (
        <>
          <div className="line">
            <div>
              <h2>{active.title}</h2>
              <small>
                Kapanış · {r.date} · {active.creator}
              </small>
            </div>
            <button onClick={() => open()}>
              <Plus />
              Yeni kontrol
            </button>
          </div>
          <div className="cards">
            {[
              ["Toplam hesap", r.rows.length],
              ["İncelenecek", count],
              ["İki listede bulunan", r.paired],
              ["Mutlak fark toplamı", money(r.absolute) + " ₺"],
            ].map(([k, n]) => (
              <section key={k}>
                <small>{k}</small>
                <b>{n}</b>
              </section>
            ))}
          </div>
          <section className="grid">
            <p>
              {bank
                ? "Fark = defter − banka."
                : "Fark = defter + karşı taraf. Borç pozitif, alacak negatif."}{" "}
              Mutlak fark toplamı yalnızca iki tarafta da bulunan hesapları
              kapsar.
            </p>
            <div className="flex">
              <input
                aria-label="Hesap kodu"
                placeholder="Hesap kodu ara"
                value={code}
                onChange={(e) => search(e.target.value)}
              />
              <button onClick={() => filterBy(!filter)}>
                {filter ? "Tüm hesaplar" : "Yalnız sorunlar"}
              </button>
              <button
                disabled={!shown.length}
                onClick={() =>
                  work(() =>
                    exportBook(
                      label + "-" + r.date,
                      [
                        "Kod",
                        "Tarih",
                        "Defter",
                        other,
                        "Fark",
                        "Hesaplanan defter",
                        "Hesaplanan diğer",
                        "Durum",
                      ],
                      shown.map((x) => [
                        x.code,
                        r.date,
                        ...[
                          x.ledger?.closing,
                          x.other?.closing,
                          x.difference,
                          x.ledger?.calculated,
                          x.other?.calculated,
                        ].map((n) => (n == null ? null : n / 100)),
                        x.issues.join(", ") || "Uyumlu",
                      ]),
                    ),
                  )
                }
              >
                <FileSpreadsheet />
                Excel
              </button>
              <button disabled={!shown.length} onClick={() => window.print()}>
                <Printer />
                PDF
              </button>
            </div>
            <small>
              Özet tüm hesapları, çıktı görünen {shown.length} hesabı kapsar.
              Tutarlar TL’dir.
            </small>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {["Hesap", "Defter", other, "Fark", "Durum"].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((x) => (
                    <tr key={x.code}>
                      <td>{x.code}</td>
                      {[x.ledger, x.other].map((a, n) => (
                        <td key={n}>
                          {show(a?.closing)}
                          {a && (
                            <small>
                              {a.calculated == null
                                ? "Sadece bakiye"
                                : "Hesaplanan " + show(a.calculated)}
                            </small>
                          )}
                          {a && a.calculated != null && (
                            <details>
                              <summary>Hareketler</summary>Açılış{" "}
                              {show(a.opening)}
                              <br />
                              {bank && n ? "Giriş" : "Borç"} {show(a.debit)}
                              <br />
                              {bank && n ? "Çıkış" : "Alacak"} {show(a.credit)}
                            </details>
                          )}
                        </td>
                      ))}
                      <td>{show(x.difference)}</td>
                      <td>
                        {x.issues.length ? (
                          x.issues.map((f) => <em key={f}>{f}</em>)
                        ) : (
                          <em className="ok">Uyumlu</em>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section>
          <h2>
            {bank
              ? "102 Bankalar ile ekstreyi karşılaştır"
              : "Cari bakiyeleri karşılaştır"}
          </h2>
          <p>
            İki listede aynı hesap için aynı kodu ve aynı kapanış tarihini
            kullan. Her hesap tek satır olmalı. Yalnızca TL, en fazla 2.000
            hesap ve 3 MB. XLSX veya noktalı virgüllü UTF-8 CSV yükle.
          </p>
          <p>
            {bank
              ? "Defterde borç ve bankada pozitif hesap bakiyesi artı işaretlidir. Banka için kullanılabilir bakiye yerine ekstre kapanışını gir."
              : "Her taraf kendi defterindeki borç bakiyesini pozitif, alacak bakiyesini negatif girer. Örneğin +1.200 TL ve −1.200 TL eşleşir."}
          </p>
          <p>
            İlk üç sütun zorunlu. Açılış ve iki hareket toplamı da girilirse
            kapanış yeniden hesaplanır. Hareket tutarlarını pozitif gir. Tarih
            biçimi YYYY-AA-GG.
          </p>
          <div className="flex">
            {["Defter", other].map((name, i) => (
              <button
                key={name}
                onClick={() =>
                  work(() =>
                    exportBook(
                      label + "-" + name,
                      columns(bank && !!i),
                      examples(bank, !!i),
                    ),
                  )
                }
              >
                <FileSpreadsheet />
                {name} şablonu
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              work(async () =>
                save({
                  kind,
                  title: f.get("title"),
                  ledger: await read(f.get("a") as File, false),
                  other: await read(f.get("b") as File, bank),
                }),
              );
            }}
          >
            <label>
              Rapor adı
              <input
                required
                name="title"
                maxLength={90}
                placeholder={label + " kontrolü"}
              />
            </label>
            {["Defter", other].map((n, i) => (
              <label key={n}>
                {n}
                <input
                  required
                  type="file"
                  name={i ? "b" : "a"}
                  accept=".xlsx,.csv"
                />
              </label>
            ))}
            <button className="primary" disabled={busy}>
              Karşılaştır ve kaydet
            </button>
          </form>
          <button
            disabled={busy}
            onClick={() =>
              work(async () => {
                const data = (second: boolean) =>
                  examples(bank, second).map((row) => {
                    const [code, date, closing, opening, debit, credit] =
                      row.map(String);
                    return { code, date, closing, opening, debit, credit };
                  });
                await save({
                  kind,
                  title: label + " · Örnek kontrol",
                  ledger: data(false),
                  other: data(true),
                });
              })
            }
          >
            Örnek kontrolü çalıştır
          </button>
        </section>
      )}
      <section className="archive">
        <h2>{label} raporları</h2>
        {!items.length && <p>Henüz rapor yok.</p>}
        {items.map((i) => (
          <div className="line" key={i.id}>
            <div>
              <b>{i.title}</b>
              <small>
                {i.creator} · {new Date(i.created).toLocaleString("tr-TR")}
              </small>
            </div>
            <div className="flex">
              <button disabled={busy} onClick={() => work(() => open(i))}>
                İncele
              </button>
              {manager && (
                <button
                  disabled={busy}
                  aria-label="Sil"
                  onClick={() => {
                    if (confirm("Rapor silinsin mi?"))
                      work(async () => {
                        await api("balances/" + i.id, undefined, "DELETE");
                        if (active?.id === i.id) await open();
                        await refresh();
                      });
                  }}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}

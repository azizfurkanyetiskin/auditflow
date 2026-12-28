import React, { useEffect, useState as state } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  LogOut,
  History,
  Plus,
  Users,
  FileSpreadsheet,
  Printer,
  Trash2,
  ArrowUpRight,
  ShieldCheck,
  Sparkles,
  ClipboardList,
  Search,
  X,
} from "lucide-react";
import {
  api,
  parse,
  sample,
  excel,
  money,
  User,
  Item,
  Row,
  Report,
} from "./data";
import "./style.css";
import Balances from "./balances";
import { Landmark, BookOpen } from "lucide-react";
const brand = (
  <strong>
    <Layers size={29} />
    AuditFlow
  </strong>
);
const time = (i: Item) =>
  new Date(i.created).toLocaleString("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const credentials = (
  <>
    <label>
      Kullanıcı adı
      <input
        name="login"
        autoCapitalize="none"
        required
        minLength={3}
        maxLength={80}
      />
    </label>
    <label>
      Şifre
      <input
        type="password"
        name="password"
        required
        minLength={10}
        maxLength={120}
        placeholder="En az 10 karakter"
      />
    </label>
  </>
);
function App() {
  const [u, user] = state<User | null>(null),
    [signup, register] = state(false),
    [busy, wait] = state(false),
    [err, error] = state("");
  const [tab, go] = state("Mutabakat"),
    [items, list] = state<Item[]>([]),
    [events, logs] = state<Item[]>([]);
  const [item, setItem] = state<Item>(),
    [r, result] = state<Report>(),
    [msg, note] = state("");
  async function run(fn: () => Promise<void>) {
    wait(true);
    error("");
    note("");
    try {
      await fn();
    } catch (e) {
      error((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function open(i: Item) {
    const report = await api<Report>("reports/" + i.id);
    setItem(i);
    result(report);
    go("Mutabakat");
  }
  async function refresh() {
    const data = await api<Item[]>("reports");
    list(data);
    if (data.length) await open(data[0]);
    else {
      setItem(undefined);
      result(undefined);
      go("Mutabakat");
    }
  }
  useEffect(() => {
    api<User>("me")
      .then((v) => {
        user(v);
        run(refresh);
      })
      .catch(() => {});
  }, []);
  async function add(data: unknown) {
    await api("reports", data);
    await refresh();
  }
  const alert = (
    <>
      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}
      {busy && <div className="progress">İşleniyor…</div>}
      {msg && <p className="note">{msg}</p>}
    </>
  );
  if (!u)
    return (
      <div className="auth">
        <div className="intro">
          {brand}
          <div>
            <small>FİNANSAL DENETİM</small>
            <h1>
              Her farkın
              <br />
              izini sür.
            </h1>
            <p>
              Defter ve karşı taraf kayıtlarını eşleştir. Mükerrer faturaları ve
              KDV farklarını tek ekranda incele.
            </p>
          </div>
          <span>
            <ShieldCheck /> Şirket bazlı çalışma alanı
          </span>
        </div>
        <section>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              run(async () => {
                user(await api<User>(signup ? "register" : "login", data));
                await refresh();
              });
            }}
          >
            <h2>{signup ? "Şirket hesabı oluştur" : "Oturum aç"}</h2>
            <p>
              {signup
                ? "İlk hesap şirket yöneticisi olur."
                : "Yeniysen şirket hesabı oluşturarak başla."}
            </p>
            {signup && (
              <label>
                Şirket adı
                <input name="title" required maxLength={90} />
              </label>
            )}
            {credentials}
            {alert}
            <button className="primary" disabled={busy}>
              {signup ? "Hesabı oluştur" : "Giriş yap"}
              <ArrowUpRight />
            </button>
            <button
              type="button"
              onClick={() => {
                register(!signup);
                error("");
              }}
            >
              {signup ? "Girişe dön" : "Yeni şirket oluştur"}
            </button>
          </form>
        </section>
      </div>
    );
  const tabs = [
    "Mutabakat",
    "Cari hesap",
    "Banka bakiyesi",
    "Fatura arşivi",
    ...(u.manager ? ["Ekip ve kayıtlar"] : []),
  ];
  return (
    <div className="layout">
      <aside>
        {brand}
        <nav>
          {tabs.map((t, i) => (
            <button
              disabled={busy}
              key={t}
              className={tab === t ? "active" : ""}
              onClick={() =>
                run(async () => {
                  if (i === 4) logs(await api<Item[]>("events"));
                  if (i === 3) list(await api<Item[]>("reports"));
                  go(t);
                })
              }
            >
              {
                [
                  <ClipboardList />,
                  <BookOpen />,
                  <Landmark />,
                  <History />,
                  <Users />,
                ][i]
              }
              {t}
            </button>
          ))}
        </nav>
        <div className="account">
          <b>{u.title}</b>
          <small>
            {u.login} · {u.manager ? "Yönetici" : "Denetçi"}
          </small>
          <button
            onClick={() =>
              run(async () => {
                await api("logout", {});
                location.reload();
              })
            }
          >
            <LogOut />
            Çıkış
          </button>
        </div>
      </aside>
      <main>
        <header>
          <div>
            <small>
              {u.title} / {tab}
            </small>
            <h1>{tab === "Mutabakat" ? "Fatura mutabakatı" : tab}</h1>
          </div>
          {tab !== "Cari hesap" && tab !== "Banka bakiyesi" && (
            <button
              disabled={busy}
              className="primary"
              onClick={() => {
                go("Yeni mutabakat");
                error("");
                note("");
              }}
            >
              <Plus />
              Yeni fatura mutabakatı
            </button>
          )}
        </header>
        {alert}
        {(tab === "Cari hesap" || tab === "Banka bakiyesi") && (
          <Balances
            key={tab}
            bank={tab === "Banka bakiyesi"}
            manager={u.manager}
          />
        )}
        {tab === "Mutabakat" &&
          (r && item ? (
            <Dashboard key={item.id} {...{ r, item, u, run, busy }} />
          ) : (
            <section className="empty">
              <FileSpreadsheet size={54} />
              <h2>İlk mutabakatını oluştur</h2>
              <p>İki liste yükle veya 49 farklı faturayla sistemi dene.</p>
              <button disabled={busy} onClick={() => run(() => add(sample()))}>
                Örnek veriyi çalıştır
              </button>
            </section>
          ))}
        {tab === "Fatura arşivi" && (
          <section>
            {!items.length && "Henüz kayıt yok."}
            {items.map((i) => (
              <div className="line" key={i.id}>
                <div>
                  <b>{i.title}</b>
                  <small>
                    {time(i)} · {i.creator}
                  </small>
                </div>
                <div className="flex">
                  <button disabled={busy} onClick={() => run(() => open(i))}>
                    İncele
                  </button>
                  {u.manager && (
                    <button
                      aria-label="Sil"
                      disabled={busy}
                      onClick={() => {
                        if (confirm(i.title + " kalıcı olarak silinsin mi?"))
                          run(async () => {
                            await api("reports/" + i.id, undefined, "DELETE");
                            await refresh();
                            go("Fatura arşivi");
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
        )}
        {tab === "Ekip ve kayıtlar" && (
          <>
            <section>
              <h2>Denetçi ekle</h2>
              <p>
                Denetçiler şirketin tüm raporlarını görüntüleyebilir ve yeni
                mutabakat oluşturabilir.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  const data = Object.fromEntries(new FormData(f));
                  run(async () => {
                    await api("members", data);
                    f.reset();
                    logs(await api<Item[]>("events"));
                    note("Denetçi eklendi.");
                  });
                }}
              >
                {credentials}
                <button className="primary" disabled={busy}>
                  Hesap aç
                </button>
              </form>
            </section>
            <section>
              <h2>Son 100 işlem</h2>
              {events.map((i, n) => (
                <div key={n} className="line">
                  {i.title}
                  <small>
                    {i.creator} · {time(i)}
                  </small>
                </div>
              ))}
            </section>
          </>
        )}
        {tab === "Yeni mutabakat" && (
          <section>
            <div className="line">
              <h2>Fatura listeleri</h2>
              <button onClick={() => excel("AuditFlow-Sablon")}>
                <FileSpreadsheet />
                Excel şablonu
              </button>
            </div>
            <p>
              Her iki listede de satıcı VKN’sini ve KDV dahil TL tutarını aynı
              işaretle kullan. VKN ve fatura no metin olmalı. Formülleri değere
              dönüştür.
            </p>
            <p>
              Tek sayfalı XLSX, UTF-8 CSV veya metin tabanlı PDF liste. CSV ve
              PDF satırlarını noktalı virgülle ayır. İlk satır aşağıdaki
              başlıkları içermeli. Son üç sütun isteğe bağlı ve yalnızca tek KDV
              oranı için geçerli.
            </p>
            <code>VKN;Fatura No;Tutar;Matrah;Oran;KDV</code>
            <p>
              Binlik ayırıcı kullanma. Her liste en fazla 3 MB ve 2.000 kayıt
              içerebilir. PDF sınırı 20 sayfa.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                run(async () =>
                  add({
                    title: d.get("title"),
                    ledger: await parse(d.get("a") as File),
                    partner: await parse(d.get("b") as File),
                  }),
                );
              }}
            >
              <label>
                Rapor adı
                <input
                  name="title"
                  required
                  maxLength={90}
                  placeholder="Örn. Aralık 2026 · Satışlar"
                />
              </label>
              {["Defter", "Karşı taraf"].map((label, i) => (
                <label key={label}>
                  {label}
                  <input
                    type="file"
                    name={i ? "b" : "a"}
                    required
                    accept=".xlsx,.csv,.pdf"
                  />
                </label>
              ))}
              <button disabled={busy} className="primary">
                Karşılaştır ve kaydet
              </button>
            </form>
            <button disabled={busy} onClick={() => run(() => add(sample()))}>
              Örnek veriyi çalıştır
            </button>
          </section>
        )}
      </main>
    </div>
  );
}
type Props = {
  r: Report;
  item: Item;
  u: User;
  run: (fn: () => Promise<void>) => Promise<void>;
  busy: boolean;
};
function Dashboard({ r, item, u, run, busy }: Props) {
  const [filter, set] = state("Tümü"),
    [q, search] = state(""),
    [detail, inspect] = state<Row>(),
    [ai, text] = state(""),
    [page, index] = state(0);
  const matches = r.rows.filter((x) => !x.flags.length).length,
    ratio = (matches / r.rows.length) * 100;
  const rows = r.rows.filter(
    (x) =>
      (x.no.toUpperCase().includes(q.toUpperCase()) || x.vkn.includes(q)) &&
      (filter === "Tümü" ||
        (filter === "Eşleşti"
          ? !x.flags.length
          : filter === "İncelenecek"
            ? x.flags.length
            : x.flags.includes(filter))),
  );
  const [printing, printMode] = state(false);
  const change = (s: string) => {
    set(s);
    index(0);
  };
  return (
    <>
      <div className="line title">
        <div>
          <h2>{item.title}</h2>
          <small>
            {time(item)} · {item.creator}
          </small>
        </div>
        <div className="flex">
          <button
            disabled={!rows.length}
            onClick={() => {
              const csv = [
                "VKN;Fatura No;Defter;Karşı taraf;Fark;Durum",
                ...rows.map((x) =>
                  [
                    x.vkn,
                    x.no,
                    x.a ? money(x.left).replaceAll(".", "") : "",
                    x.b ? money(x.right).replaceAll(".", "") : "",
                    money(x.left - x.right).replaceAll(".", ""),
                    x.flags.join(", ") || "Eşleşti",
                  ].join(";"),
                ),
              ];
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob(["\ufeff", csv.join("\r\n")], {
                  type: "text/csv;charset=utf-8",
                }),
              );
              a.download = "AuditFlow.csv";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            }}
          >
            CSV
          </button>
          <button
            disabled={!rows.length}
            onClick={() => excel("AuditFlow", rows)}
          >
            <FileSpreadsheet />
            Excel
          </button>
          <button
            disabled={!rows.length}
            onClick={() => {
              printMode(true);
              setTimeout(() => {
                window.print();
                printMode(false);
              }, 150);
            }}
          >
            <Printer />
            PDF
          </button>
        </div>
      </div>
      <div className="cards">
        {[
          ["Tekil fatura", r.rows.length],
          ["İncelenecek", r.rows.length - matches],
          ["Net fark", money(r.net) + " ₺"],
          ["Mutlak fark toplamı", money(r.absolute) + " ₺"],
        ].map(([a, b]) => (
          <section key={a}>
            <small>{a}</small>
            <b>{b}</b>
          </section>
        ))}
      </div>
      <div className="panels">
        <section className="stats">
          <div
            className="ring"
            style={{
              background: "conic-gradient(#0a927a " + ratio + "%,#f3b356 0)",
            }}
          >
            <b>%{ratio.toFixed(0)}</b>
          </div>
          <div>
            <h2>{matches} eşleşme</h2>
            <p>VKN + fatura no</p>
            <button onClick={() => change("İncelenecek")}>
              Farkları incele
            </button>
          </div>
        </section>
        <section>
          <h2>Kontrol sonuçları</h2>
          <div className="tags">
            {Object.entries(r.counts).map(([k, n]) => (
              <button key={k} onClick={() => change(k)}>
                {k} <b>{n}</b>
              </button>
            ))}
            {!Object.keys(r.counts).length && "Tüm kayıtlar eşleşti."}
          </div>
          <small>Bir faturada birden fazla bulgu olabilir.</small>
        </section>
      </div>
      <section className="insight">
        <div className="flex">
          <Sparkles />
          <b>İnceleme önerisi</b>
        </div>
        <p>
          {ai ||
            (r.counts["Mükerrer"]
              ? "Önce tekrarlanan satırları kontrol et. Tüm satırlar toplama dahil olduğu için tekrarlar net farkı etkileyebilir."
              : r.rows.length === matches
                ? "Listeler eşleşiyor. Belgelerin doğruluğunu ayrıca kontrol et."
                : "Tek taraflı belgeleri ve tutar farklarını kaynak belgelerle karşılaştır.")}
        </p>
        {u.ai ? (
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                text(
                  (
                    await api<{ text: string }>(
                      "reports/" + item.id + "/ai",
                      {},
                    )
                  ).text,
                );
              })
            }
          >
            Yalnızca adetleri gönder ve AI ile yorumla
          </button>
        ) : (
          <small>Kural tabanlı öneri · Yapay zekâ bağlantısı kapalı</small>
        )}
      </section>
      <section className="grid">
        <div className="line">
          <h2>Faturalar · {rows.length}</h2>
          <div className="flex">
            <Search />
            <input
              placeholder="VKN veya fatura no"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                index(0);
              }}
            />
            <select value={filter} onChange={(e) => change(e.target.value)}>
              {["Tümü", "İncelenecek", ...Object.keys(r.counts), "Eşleşti"].map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
          </div>
        </div>
        <small>
          Filtre · {filter} {q} — Özet tüm faturaları, dışa aktarma filtrelenen
          satırları kapsar.
        </small>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Fatura / VKN",
                  "Defter ₺",
                  "Karşı taraf ₺",
                  "Fark ₺",
                  "Durum",
                ].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(printing ? rows : rows.slice(page * 15, page * 15 + 15)).map(
                (x) => (
                  <tr key={x.vkn + x.no} onClick={() => inspect(x)}>
                    <td>
                      <b>{x.no}</b>
                      <small>{x.vkn}</small>
                    </td>
                    <td>{x.a ? money(x.left) : "—"}</td>
                    <td>{x.b ? money(x.right) : "—"}</td>
                    <td>{money(x.left - x.right)}</td>
                    <td>
                      {x.flags.length ? (
                        x.flags.map((f) => <em key={f}>{f}</em>)
                      ) : (
                        <em className="ok">Eşleşti</em>
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
        <div className="line pager">
          <button disabled={!page} onClick={() => index(page - 1)}>
            Önceki
          </button>
          {page + 1} / {Math.max(1, Math.ceil(rows.length / 15))}
          <button
            disabled={(page + 1) * 15 >= rows.length}
            onClick={() => index(page + 1)}
          >
            Sonraki
          </button>
        </div>
      </section>
      {detail && (
        <div className="veil" onClick={() => inspect(undefined)}>
          <section onClick={(e) => e.stopPropagation()}>
            <div className="line">
              <h2>{detail.no}</h2>
              <button onClick={() => inspect(undefined)}>
                <X />
              </button>
            </div>
            <small>VKN {detail.vkn}</small>
            {[detail.ledger, detail.partner].map((list, n) => (
              <div key={n}>
                <h3>
                  {n ? "Karşı taraf" : "Defter"} · {list.length} satır
                </h3>
                {list.map((i, j) => (
                  <p key={j}>
                    {i.total} ₺{" "}
                    {i.base
                      ? " · Matrah " +
                        i.base +
                        " · %" +
                        i.rate +
                        " · KDV " +
                        i.vat
                      : " · KDV bilgisi yok"}
                  </p>
                ))}
              </div>
            ))}
          </section>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

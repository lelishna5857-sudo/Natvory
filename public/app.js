const $ = (q) => document.querySelector(q),
  main = $("main"),
  panel = $("aside"),
  dialog = $("dialog");
const e = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const pic = (x, y, w, h, c) =>
  `<svg aria-hidden="true" class="pic ${c}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid slice"><image href="/assets/reference.jpg" width="1200" height="630"/></svg>`;
const paths = [
  "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 14h1 M14 14h1 M8 17h1",
  "M3 4h18v13H3z M12 17v4 M7 21h10",
  "M3 20v-2a6 6 0 0 1 12 0v2 M9 4a3 3 0 1 1 0 6a3 3 0 1 1 0-6 M16 5q6 3 0 6 M17 13q5 1 4 7",
  "M4 16v-4a8 8 0 0 1 16 0v4 M4 13h4v7H4z M16 13h4v7h-4z",
  "M12 6Q6 3 2 5v15q4-2 10 1q5-3 10-1V5q-5-2-10 1v15",
  "M12 20v-8 M11 11h2 M8 6q-5 5 0 10 M16 6q5 5 0 10 M5 3q-8 8 0 16 M19 3q8 8 0 16",
  "M12 12C-1 -5 -1 29 12 12S25 29 12 12",
];
const icon = (i = 0) =>
  `<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="${paths[i] || paths[0]}"/></svg>`;
const resp = await (await fetch("/api/products/natvori-2027")).json();
let d = resp.content;
const key = "natvori27-draft";
if ((panel || location.search === "?draft") && localStorage.getItem(key)) {
  d = JSON.parse(localStorage.getItem(key));
  if (
    d.price === 7000 &&
    resp.content.price === 6990 &&
    !localStorage.getItem(key + "-price-v2")
  )
    d.price = 6990;
}
const price = () => Number(d.price).toLocaleString("ru") + " ₽";
const docs = {
  privacy: "Политика конфиденциальности",
  consent: "Согласие на обработку данных",
  offer: "Оферта и условия возврата",
};
const link = (k) => `<button data-doc="${k}">${docs[k]}</button>`;
const button = (o) =>
  o.button
    ? `<button class="gold" data-buy>${e(o.button)} <span>→</span></button>`
    : "";
const list = (s, icons) =>
  "<ul>" +
  s
    .split("\n")
    .map((x, i) => "<li>" + (icons ? icon(i + 1) : "<b>✓</b>") + e(x) + "</li>")
    .join("") +
  "</ul>";
const title = (o) => "<h2>" + e(o.title) + "</h2>";
const img = (o) => (o.image ? '<img alt="" src="' + e(o.image) + '">' : "");
function render() {
  let blocks = d.blocks.filter((o) => !o.hide);
  let nav = Object.entries({
    program: "Программа",
    format: "Формат",
    about: "Обо мне",
    faq: "FAQ",
  })
    .filter(([id]) => blocks.some((o) => o.id === id))
    .map(([id, t]) => '<a href="#' + id + '">' + t + "</a>")
    .join("");
  main.innerHTML =
    blocks
      .map((o) => {
        let h = title(o),
          p = "<p>" + e(o.text) + "</p>",
          b = button(o);
        switch (o.id) {
          case "hero":
            h = `<header><div>${e(d.author)}<small>${e(d.role)}</small></div><nav>${nav}</nav></header><div class="portrait">${img(o) || pic(391, 23, 186, 215, "woman")}</div>${pic(730, 18, 79, 71, "pine")}${pic(747, 141, 62, 97, "lights")}<div class="copy"><h1>${e(o.title)}</h1>${p}<div class="date">${icon()} ${e(o.date)}</div>${b}</div>`;
            break;
          case "intro":
            h =
              pic(391, 240, 50, 84, "left") +
              pic(721, 240, 88, 84, "right") +
              h +
              p;
            break;
          case "program":
            h =
              pic(730, 18, 79, 71, "sprig start") +
              h +
              pic(730, 18, 79, 71, "sprig end");
            h += `<div class="days">${o.items.map(([date, t, desc], i) => `<button data-day="${i}">${icon()}<strong>${e(date)}</strong>${e(t)}</button>`).join("")}</div>`;
            break;
          case "format":
            h =
              pic(391, 419, 57, 112, "left") +
              "<div>" +
              h +
              list(o.list) +
              "</div><div><h2>" +
              e(o.subtitle) +
              "</h2>" +
              list(o.second, true) +
              "</div>";
            break;
          case "about":
            h =
              '<div class="bio">' +
              (img(o) || pic(411, 539, 70, 70, "avatar")) +
              "<div>" +
              h +
              p +
              "</div></div><div><blockquote>" +
              e(o.quote) +
              "</blockquote>" +
              b +
              "</div>";
            break;
          case "faq":
            h += o.items
              .map(
                ([q, a]) =>
                  "<details><summary>" +
                  e(q) +
                  "</summary><p>" +
                  e(a) +
                  "</p></details>",
              )
              .join("");
            break;
          case "join":
            h += p + b;
            break;
          default:
            h += img(o) + p + b;
        }
        return '<section id="' + e(o.id) + '">' + h + "</section>";
      })
      .join("") +
    `<footer><div>© ${e(d.author)}<p>${e(d.details)}</p>${e(d.contact)}</div><div>${Object.keys(docs).map(link).join("")}</div></footer>`;
}
function show(html) {
  $("#body").innerHTML = html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
$(".close").onclick = () => dialog.close();
main.onclick = (ev) => {
  let t = ev.target.closest("button");
  if (!t) return;
  if (t.dataset.day) {
    let [day, name, desc] = d.blocks.find((o) => o.id === "program").items[
      t.dataset.day
    ];
    show(
      "<small>" +
        e(day) +
        "</small><h2>" +
        e(name) +
        "</h2><p>" +
        e(desc) +
        '</p><button class="gold" id="next">Хочу присоединиться →</button>',
    );
    $("#next").onclick = register;
  }
  if (t.dataset.doc)
    show(
      "<h2>" +
        docs[t.dataset.doc] +
        "</h2><p>" +
        e(d[t.dataset.doc] || "Документ готовится. Продажи пока закрыты.") +
        "</p>",
    );
  if (t.hasAttribute("data-buy")) register();
};
function register() {
  let live = resp.live && !panel && location.search !== "?draft";
  show(
    `<h2>Регистрация</h2>НаТвори свой Новый год — 2027<p class="amount">Стоимость участия · ${price()}</p><form><label>Имя<input required autocomplete="given-name" maxlength="80" name="person"></label><label>Электронная почта<input type="email" required maxlength="200" name="email" autocomplete="email"></label>${Object.keys(
      docs,
    )
      .map(
        (k) =>
          "<details><summary>" +
          docs[k] +
          "</summary><p>" +
          e(d[k] || "Документ готовится.") +
          "</p></details>",
      )
      .join(
        "",
      )}<label><input type="checkbox" required name="offer"> Принимаю условия оферты</label><label><input type="checkbox" required name="consent"> Даю согласие на обработку персональных данных</label><button class="gold" ${live ? "" : "disabled"}>Перейти к оплате</button><p role="status">${live ? "Оплата на странице Т-Банка" : "Продажи пока закрыты. Данные не отправляются."}</p></form>`,
  );
  $("form").onsubmit = async (ev) => {
    ev.preventDefault();
    if (!live) return;
    const form = ev.target,
      submit = form.querySelector("button");
    submit.disabled = true;
    try {
      let r = await fetch("/api/products/natvori-2027/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(form)),
          revision: resp.revision,
        }),
      });
      if (!r.ok) throw Error();
      location.assign((await r.json()).url);
    } catch {
      form.querySelector("p[role]").textContent =
        "Не удалось открыть оплату. Обнови страницу и попробуй снова.";
      submit.disabled = false;
    }
  };
}
render();
if (panel) {
  const names = {
    title: "Заголовок",
    date: "Даты",
    text: "Текст",
    button: "Кнопка",
    quote: "Цитата",
    list: "Список",
    subtitle: "Подзаголовок",
    second: "Формат",
    contact: "Контакты",
    author: "Имя в шапке",
    role: "Должность",
    details: "Реквизиты",
    price: "Цена, ₽",
    ...docs,
  };
  function save() {
    render();
    try {
      localStorage.setItem(key, JSON.stringify(d));
      $("#msg").textContent = "Черновик сохранён в браузере";
    } catch {
      $("#msg").textContent = "Память заполнена. Скачай файл.";
    }
  }
  function editor() {
    panel.innerHTML =
      '<h3>Редактор лендинга</h3><a href="/natvori-2027?draft" target="_blank">Предпросмотр черновика ↗</a><p>Правки остаются в этом браузере. Скачай изменения для переноса.</p><div id="msg"></div>';
    function action(g, n, f) {
      let b = document.createElement("button");
      b.textContent = n;
      b.onclick = f;
      g.append(b);
    }
    function field(g, obj, k, n) {
      let l = document.createElement("label"),
        i = document.createElement("textarea");
      l.textContent = n || names[k];
      i.value = obj[k];
      i.rows = Math.min(10, Math.ceil(i.value.length / 30) + 1);
      i.oninput = () => {
        obj[k] = k === "price" ? Number(i.value) : i.value;
        if (k === "price") localStorage.setItem(key + "-price-v2", "1");
        save();
      };
      l.append(i);
      g.append(l);
    }
    function group(t) {
      let g = document.createElement("details");
      g.innerHTML = "<summary>" + e(t) + "</summary>";
      panel.append(g);
      return g;
    }
    d.blocks.forEach((o, j) => {
      let g = group(
        j +
          1 +
          " · " +
          o.title.replaceAll("\n", " ") +
          (o.hide ? " (скрыт)" : ""),
      );
      g.ontoggle = () => {
        if (g.open) document.getElementById(o.id)?.scrollIntoView();
      };
      function change(f) {
        f();
        editor();
        save();
      }
      for (let n of [-1, 1])
        if (d.blocks[j + n])
          action(g, n < 0 ? "↑ Выше" : "↓ Ниже", () =>
            change(() => d.blocks.splice(j + n, 0, d.blocks.splice(j, 1)[0])),
          );
      action(g, o.hide ? "Показать" : "Скрыть", () =>
        change(() => (o.hide = !o.hide)),
      );
      for (let k in o) if (names[k]) field(g, o, k);
      if (o.items) {
        o.items.forEach((row, i) => {
          row.forEach((v, k) =>
            field(
              g,
              row,
              k,
              i +
                1 +
                " · " +
                (o.id === "faq"
                  ? ["Вопрос", "Ответ"]
                  : ["Дата", "Тема", "Описание"])[k],
            ),
          );
          action(g, "Удалить пункт", () => change(() => o.items.splice(i, 1)));
        });
        action(g, "Добавить пункт", () =>
          change(() =>
            o.items.push(
              o.id === "faq"
                ? ["Вопрос", "Ответ"]
                : ["Дата", "Тема", "Описание"],
            ),
          ),
        );
      }
      if (["hero", "about"].includes(o.id) || o.id.startsWith("custom")) {
        let input = document.createElement("input");
        input.type = "file";
        input.accept = "image/png,image/jpeg,image/webp";
        g.append("Заменить фото", input);
        input.onchange = async () => {
          if (!input.files.length) return;
          let a = await createImageBitmap(input.files[0]),
            c = document.createElement("canvas"),
            s = Math.min(1, 1400 / Math.max(a.width, a.height));
          c.width = a.width * s;
          c.height = a.height * s;
          c.getContext("2d").drawImage(a, 0, 0, c.width, c.height);
          o.image = c.toDataURL("image/jpeg", 0.9);
          save();
        };
        action(g, "Убрать замену", () => change(() => delete o.image));
      }
    });
    action(panel, "+ Добавить блок", () => {
      d.blocks.push({
        id: "custom" + Date.now(),
        title: "Новый блок",
        text: "",
        button: "",
      });
      editor();
      save();
    });
    let g = group("Шапка, цена, подвал и документы");
    for (let k in d) if (names[k]) field(g, d, k);
    action(panel, "Скачать изменения", () => {
      let a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)]));
      a.download = "content.json";
      a.click();
    });
    action(panel, "Вернуть версию сайта", () => {
      if (confirm("Сбросить местные правки?")) {
        localStorage.removeItem(key);
        location.reload();
      }
    });
    if (resp.publish)
      action(panel, "Опубликовать", async () => {
        let token = prompt("Ключ редактора");
        if (!token) return;
        let r = await fetch("/api/products/natvori-2027", {
          method: "PUT",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ content: d, revision: resp.revision }),
        });
        if (r.ok) {
          localStorage.removeItem(key);
          location.reload();
        } else
          alert("Не опубликовано. Проверь ключ, цену и актуальность версии.");
      });
  }
  editor();
}
const order = new URLSearchParams(location.search).get("order");
if (order && /^[a-f0-9]{32}$/.test(order)) {
  async function check() {
    let r = await fetch("/api/orders/" + order);
    let status = r.ok ? (await r.json()).status : "unknown";
    show(
      "<h2>" +
        ({
          paid: "Участие подтверждено",
          failed: "Оплата не прошла",
          pending: "Ждём ответ банка",
        }[status] || "Статус недоступен") +
        "</h2><p>" +
        (status === "paid"
          ? "Спасибо! Проверь электронную почту."
          : "Если деньги списаны, не плати повторно. Обнови страницу через несколько минут.") +
        "</p>",
    );
    if (status === "pending")
      setTimeout(() => {
        if (dialog.open) check();
      }, 6000);
  }
  check();
}

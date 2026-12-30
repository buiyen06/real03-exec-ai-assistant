import { html } from "hono/html";

export const sections = ["Tổng quan", "Công việc", "Sổ chi tiêu", "Danh bạ", "Hội thoại", "Cài đặt"];
export function page(title: string, body: unknown, signed = true, vip = true) {
  return html`<!doctype html><html lang="vi"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${title} · ProximaExec</title>
    <style>
      *{box-sizing:border-box}
      body{margin:0;background:#f4f6f3;color:#16352d;font:16px/1.55 system-ui;overflow-wrap:anywhere}
      main,header{max-width:1120px;margin:auto;padding:24px}
      header,nav,.row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
      header{justify-content:space-between;border-bottom:1px solid #cedbd4}
      strong{font-size:22px;letter-spacing:-.7px}
      strong:before{content:"✳";color:#b27121;margin-right:10px}
      h1{font:500 clamp(32px,5vw,52px) Georgia;letter-spacing:-1px}
      h2{font-size:21px;margin:24px 0 10px}
      article{background:white;padding:20px;border:1px solid #dce4dd;border-radius:18px;margin:10px 0}
      .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));gap:12px}
      .grid article:first-child{background:#124b40;color:white}
      b{display:block;font-size:24px}
      p{white-space:pre-wrap}
      input,button,a,summary{max-width:100%;font:inherit;min-height:44px;min-width:44px;padding:10px 14px;border-radius:10px}
      input{width:100%;border:1px solid #a4b7ae;margin:5px 0 12px;color:inherit}
      button,a,summary{display:inline-flex;align-items:center;cursor:pointer;text-decoration:none;border:0;color:#125548;background:#e2ede7}
      button,[aria-current],a:hover{background:#126052;color:white}
      .login{max-width:430px;margin:8vh auto}
      small{color:#50695e}
      @media(max-width:600px){main,header{padding:16px}nav{display:grid;grid-template-columns:1fr 1fr}article{padding:14px}}
    </style></head><body>
    <header><strong>ProximaExec</strong>${signed && html`<form method="post" action="/logout"><button>Đăng xuất</button></form>`}</header>
    <main>${signed && vip && html`<nav>${sections.map((name, i) => html`<a href="/?tab=${i}" ${name === title ? html`aria-current="page"` : ""}>${name}</a>`)}</nav>`}
    <h1>${title}</h1>${body}</main></body></html>`;
}

export const loginPage = (error = "") => page("Trợ lý điều hành", html`
  <article class="login"><h2>Đăng nhập</h2><p>${error}</p>
  <form method="post" action="/login">
    <label>Email<input type="email" name="email" autocomplete="username" required></label>
    <label>Mật khẩu<input type="password" name="password" autocomplete="current-password" required></label>
    <button>Vào không gian làm việc</button>
  </form></article>`, false);

/* =========================================================
   BUSCA DE CLUBES E CAMPEONATOS (página inicial)
   Procura nos jogos do acervo.js e das semanas.js e mostra o mais
   recente primeiro, para achar rápido a última vez que um clube
   ou campeonato teve banner.
   ========================================================= */
(function(){
  const NOMES_DIA = ["domingo","segunda","terça","quarta","quinta","sexta","sábado"];
  const pad = n => String(n).padStart(2, "0");
  const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const urlArq = p => p.split("/").map(encodeURIComponent).join("/");
  const fromKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };

  const FASES = /\b(final|finais|semifinal|semifinais|quartas de final|oitavas de final|playoffs?|primeira fase|fase de grupos|silver|jogo das lendas|etapa [^\s]+)\b/gi;
  const INICIO_CAMP = /^(campeonato|copa|liga|supercopa|super copa|euroliga|libertadores|champions|circuito|desafio)\b/i;
  const ADJ = new Set(["russo","frances","francês","alemao","alemão","saudita","ingles","inglês","americano","argentino","feminino","feminina","masculino","masculina","europeia","europeu","dos","das","de","do","da","campeoes","campeões","nacional","brasileiro","brasileira","lnf","silver","futsal","volei","vôlei","basquete","futebol","areia","sub-20","paulista","intercontinental"]);

  /* Separa campeonato e clubes de um texto como "CAMPEONATO ALEMÃO Bayern x Colônia" */
  function analisar(confronto, campeonato){
    let s = String(confronto || "").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
    let camp = campeonato || "";
    const partes = s.split(/\s+x\s+/i);
    if (partes.length < 2) return { clubes: [], camp: [camp, s].filter(Boolean).join(" ") };
    let esq = partes[0], dir = partes.slice(1).join(" x ");
    dir = dir.split(/\s+-\s*/)[0];

    /* prefixo do campeonato à esquerda */
    const toks = esq.split(" ");
    let i = 0;
    while (i < toks.length && /^[A-ZÀ-Ý0-9][A-ZÀ-Ý0-9\-]*$/.test(toks[i]) || (i > 0 && i < toks.length && /^(de|da|do|dos|das|e)$/i.test(toks[i]) && /^[A-ZÀ-Ý]/.test(toks[i - 1]))) i++;
    if (i >= 2 && i < toks.length){
      camp = (camp + " " + toks.slice(0, i).join(" ")).trim();
      esq = toks.slice(i).join(" ");
    } else if (INICIO_CAMP.test(esq) && toks.length > 2){
      let j = 1;
      while (j < toks.length - 1 && ADJ.has(norm(toks[j]))) j++;
      camp = (camp + " " + toks.slice(0, j).join(" ")).trim();
      esq = toks.slice(j).join(" ");
    }
    const limpa = t => t.replace(FASES, " ").replace(/\s+/g, " ").trim();
    esq = limpa(esq); dir = limpa(dir);
    return { clubes: [esq, dir].filter(Boolean), camp };
  }

  /* ---------- Junta os jogos (semanas.js tem prioridade, como no app.js) ---------- */
  const jogos = [];
  const datasCuradas = new Set();
  (typeof SEMANAS !== "undefined" ? SEMANAS : []).forEach(sem => {
    const [y, m0] = sem.id.split("-").map(Number);
    sem.jogos.forEach((j, i) => {
      const [d, m] = j.data.split("/").map(Number);
      const key = (m < m0 ? y + 1 : y) + "-" + pad(m) + "-" + pad(d);
      datasCuradas.add(key);
      const ext = j.ext || ".jpg";
      jogos.push({ key, confronto:j.confronto, campeonato:j.campeonato || "", modalidade:j.modalidade || "", hora:j.hora || "",
        thumb:`banners/${sem.id}/jogo-${pad(i + 1)}-pre-desk${ext}`, ...analisar(j.confronto, j.campeonato) });
    });
  });
  (typeof ACERVO !== "undefined" ? ACERVO : []).filter(a => !datasCuradas.has(a.data)).forEach(a => {
    const arq = a.src && (a.src["pre-desk"] || a.src["live-desk"] || Object.values(a.src)[0]);
    jogos.push({ key:a.data, confronto:a.confronto, campeonato:a.campeonato || "", modalidade:"", hora:a.hora || "",
      thumb: arq ? urlArq(arq) : "", ...analisar(a.confronto, a.campeonato) });
  });
  jogos.forEach(j => {
    j.nClubes = j.clubes.map(norm);
    j.nCamp = norm(j.camp + " " + j.campeonato);
    j.nTudo = norm([j.confronto, j.campeonato, j.modalidade].join(" "));
  });
  jogos.sort((a, b) => b.key.localeCompare(a.key));

  /* ---------- Tela ---------- */
  const $ = id => document.getElementById(id);
  const campo = $("q"), saida = $("q-out"), painel = $("panel-meses");
  let modo = "tudo", mostrar = 12;

  function bate(j, termos){
    return termos.every(t =>
      modo === "clube" ? j.nClubes.some(c => c.includes(t)) :
      modo === "camp"  ? j.nCamp.includes(t) :
      j.nTudo.includes(t));
  }
  function quando(key){
    const d = fromKey(key), h = new Date(); h.setHours(0, 0, 0, 0);
    const dias = Math.round((h - d) / 86400000);
    const txt = NOMES_DIA[d.getDay()] + ", " + pad(d.getDate()) + "/" + pad(d.getMonth() + 1);
    const rel = dias === 0 ? "hoje" : dias === 1 ? "ontem" : dias > 1 ? "há " + dias + " dias" : "em " + (-dias) + (dias === -1 ? " dia" : " dias");
    return { txt, rel };
  }
  function item(j, primeiro){
    const q = quando(j.key);
    const nome = j.clubes.length ? j.clubes.join(" x ") : j.confronto;
    const camp = [j.campeonato, j.camp].find(Boolean) || "";
    return `<a class="r${primeiro ? " last" : ""}" href="jogos.html#${j.key}">
      <span class="r-img">${j.thumb ? `<img src="${esc(j.thumb)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>
      <span class="r-txt">
        ${primeiro ? '<span class="r-badge">Último jogo</span>' : ""}
        <b>${esc(nome)}</b>
        ${camp ? `<span class="r-camp">${esc(camp)}</span>` : ""}
        <span class="r-when">${q.txt}${j.hora ? ", " + esc(j.hora) : ""} · ${q.rel}</span>
      </span>
      <span class="r-go" aria-hidden="true">›</span>
    </a>`;
  }
  function buscar(){
    const texto = norm(campo.value);
    document.querySelectorAll(".r-clear").forEach(b => b.hidden = !texto);
    painel.hidden = !!texto;
    if (!texto){ saida.innerHTML = ""; saida.hidden = true; return; }
    saida.hidden = false;
    const termos = texto.split(" ");
    const achados = jogos.filter(j => bate(j, termos));
    if (!achados.length){
      saida.innerHTML = `<div class="r-empty"><b>Nenhum jogo encontrado para “${esc(campo.value.trim())}”.</b><span>Tente só uma parte do nome, como “real” ou “flamengo”${modo !== "tudo" ? ", ou procure em “Tudo”" : ""}.</span></div>`;
      return;
    }
    const lista = achados.slice(0, mostrar).map((j, i) => item(j, i === 0)).join("");
    const mais = achados.length > mostrar ? `<button class="r-more" id="q-more">Mostrar mais ${Math.min(12, achados.length - mostrar)} de ${achados.length - mostrar} restantes</button>` : "";
    saida.innerHTML = `<div class="r-sum" aria-live="polite">${achados.length} ${achados.length === 1 ? "jogo encontrado" : "jogos encontrados"}, do mais recente ao mais antigo</div>${lista}${mais}`;
    const b = $("q-more"); if (b) b.onclick = () => { mostrar += 12; buscar(); };
  }
  campo.addEventListener("input", () => { mostrar = 12; buscar(); });
  document.querySelectorAll("[data-modo]").forEach(b => b.onclick = () => {
    modo = b.dataset.modo; mostrar = 12;
    document.querySelectorAll("[data-modo]").forEach(x => x.setAttribute("aria-pressed", x === b));
    buscar(); campo.focus();
  });
  document.querySelectorAll(".r-clear").forEach(b => b.onclick = () => { campo.value = ""; buscar(); campo.focus(); });
  document.querySelectorAll("[data-ex]").forEach(b => b.onclick = () => { campo.value = b.dataset.ex; mostrar = 12; buscar(); campo.focus(); });
  campo.addEventListener("keydown", e => { if (e.key === "Escape"){ campo.value = ""; buscar(); } });
  const inicial = new URLSearchParams(location.search).get("q");
  if (inicial){ campo.value = inicial; buscar(); }
  window.__BUSCA = { jogos, analisar };
})();

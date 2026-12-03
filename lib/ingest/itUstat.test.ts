import { describe, expect, it } from "vitest";
import { jsArrayAt, ustatFacts, ustatList, ustatPage } from "./itUstat";

const list = `<tbody><tr><td><a href="/dati/didattica/italia/atenei-statali/torino">Università degli studi di Torino</a></td><td>Piemonte</td><td>Statale</td></tr><tr><td><a href="/dati/didattica/italia/atenei-non-statali/milano-bocconi">Università Commerciale Luigi Bocconi di Milano</a></td><td>Lombardia</td><td>Non statale</td></tr><tr><td><a href="/dati/didattica/italia/atenei-non-statali/napoli-pegaso">Università telematica &quot;Pegaso&quot; di Napoli</a></td><td>Campania</td><td>Non statale</td></tr></tbody>`;

const page = `
<div><a href="https://www.unito.it
" title="Sito web ateneo">Sito web ateneo</a></div>
<div class="objTitle">Popolazione studentesca</div>
<table id="T01-STUD" class="dataTable"></table>
<script> $('#T01-STUD').DataTable({
  data: [["Immatricolati <span class='table-tooltip glyphicon'><span class='custom-tooltip'><strong>Immatricolati</strong> Per IMMATRICOLATO ...</span></span>","13819","8449","606","2024/2025"],["Iscritti <span class='table-tooltip glyphicon'><span class='custom-tooltip'><strong>Iscritti</strong> Per ISCRITTO ...</span></span>","79122","49049","3958","2024/2025"],["Laureati","14859","9533","447","2024"]],
  columns: [{title:"Studenti"}]
});</script>
<div class="objTitle">Personale di Ateneo - anno 2025</div>
<table id="T02-PERS" class="dataTable"></table>
<script> data: [["Personale docente e ricercatore ","3979","21.3"],["Personale non docente ","2223","-"]], </script>
<div class="objTitle">Contribuzione media, esoneri e borse di studio per studenti iscritti a corsi di laurea triennale, magistrale e a ciclo unico - a.a. 2024/2025</div>
<table id="T03-DSU" class="dataTable"></table>
<script> data: [["Contribuzione media (€) ","1407"],["Studenti totalmente esonerati ","23976"],],
 columns: [] </script>`;

describe("USTAT: разбор страниц", () => {
  it("список вузов с типом", () => {
    const l = ustatList(list);
    expect(l).toHaveLength(3);
    expect(l[0]).toMatchObject({ slug: "torino", name: "Università degli studi di Torino", region: "Piemonte", statale: true });
    expect(l[2]).toMatchObject({ slug: "napoli-pegaso", name: 'Università telematica "Pegaso" di Napoli', statale: false });
  });
  it("JS-массив с подсказками и висячей запятой", () => {
    expect(jsArrayAt('x data: [["a <b>b</b>","1"],["c","2"],], y', 0)).toEqual([["a b", "1"], ["c", "2"]]);
    expect(jsArrayAt("data: [[broken", 0)).toBeNull();
  });
  it("страница: сайт, таблицы и заголовки", () => {
    const p = ustatPage(page);
    expect(p.host).toBe("unito.it");
    expect(p.tables["T01-STUD"].rows[1]).toEqual(["Iscritti", "79122", "49049", "3958", "2024/2025"]);
    expect(p.tables["T02-PERS"].title).toBe("Personale di Ateneo - anno 2025");
  });
  it("факты: студенты, иностранцы, доля, преподаватели, плата, тип", () => {
    const f = Object.fromEntries(ustatFacts({ name: "Università degli studi di Torino", statale: true }, ustatPage(page)).map((x) => [x.field, x]));
    expect(f.students_total).toMatchObject({ value: 79122, as_of: "2024/2025" });
    expect(f.students_intl.value).toBe(3958);
    expect(f.intl_share.value).toBeCloseTo(0.05, 3);
    expect(f.staff_academic).toMatchObject({ value: 3979, as_of: "2025" });
    expect(f.tuition_avg).toMatchObject({ value: 1407, unit: "EUR", as_of: "2024/2025" });
    expect(f.institution_type.value).toBe("государственный (statale)");
  });
  it("дистанционный негосударственный вуз; пустые таблицы — без чисел", () => {
    const f = ustatFacts({ name: 'Università telematica "Pegaso"', statale: false }, ustatPage("<p>нет таблиц</p>"));
    expect(f.map((x) => x.field)).toEqual(["institution_type"]);
    expect(f[0].value).toBe("негосударственный (non statale), дистанционный (università telematica)");
  });
});

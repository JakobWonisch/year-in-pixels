import _hyperscript from "hyperscript.org"; "hyperscript.org";
import { getYear, getCategory, setYear, setCategory } from "./state.mjs";
import { saveColors, saveCategory, loadCategories, loadColors } from "./datasource.mjs";
import { CATEGORY_SUGGESTIONS } from "./constants.mjs";

window._hyperscript = _hyperscript;
window._hyperscript.browserInit();

window.save = function save() {
    const colors = Array.prototype.slice.call(document.querySelectorAll("#pixels i")).map(function (e) {
        return e.getAttribute('data-color')
    }).join('');

    saveColors(getYear(), getCategory(), colors);
}

function calcDayOfYear(year, month, day) {
    // https://stackoverflow.com/questions/8619879/javascript-calculate-the-day-of-the-year-1-366
    const now = new Date(year, month, day);
    const start = new Date(year, 0, 0);
    const diff = (now - start) + ((start.getTimezoneOffset() - now.getTimezoneOffset()) * 60 * 1000);
    const oneDay = 1000 * 60 * 60 * 24;
    return Math.floor(diff / oneDay);
}

window.changeYear = function changeYear(d) {
    setYear((Number(getYear()) + d).toString());
    render();
}

window.changeCategory = function changeCategory(d) {
    setCategory(getCategory() + d);
    render();
}

window.updateCategory = function updateCategory(text) {
    saveCategory(getYear(), getCategory(), text);
    render();
}

let pixelSize = 16;
const GRID_COLS = 12;
const GRID_ROWS = 31;

function fitGrid() {
    const area = document.getElementById("grid-area");
    const daysElement = document.querySelector(".days");
    const titleElement = document.querySelector("#pixels .month-title");
    const titleHeight = titleElement ? titleElement.offsetHeight : 0;
    daysElement.style.paddingTop = titleHeight + "px";

    // the day column's width depends on --px (font scales with it), so
    // measure again after the first pass to converge on the final size
    for (let i = 0; i < 2; i++) {
        const px = Math.max(4, Math.floor(Math.min(
            (area.clientWidth - daysElement.offsetWidth - 3) / GRID_COLS,
            (area.clientHeight - titleHeight) / GRID_ROWS
        )));
        pixelSize = px;
        document.documentElement.style.setProperty("--px", px + "px");
    }
}

function selectCell(el) {
    document.querySelectorAll("#pixels i.border").forEach(e =>
        e.classList.remove("border", "border-2", "border-dark", "rounded"));
    document.querySelectorAll("#pixels .row-hl, #pixels .col-hl").forEach(e =>
        e.classList.remove("row-hl", "col-hl"));
    document.querySelectorAll(".days .hl, #pixels .hl").forEach(e =>
        e.classList.remove("hl"));

    el.classList.add("border", "border-2", "border-dark", "rounded");

    const m = el.dataset.m;
    const d = el.dataset.d;
    document.querySelectorAll(`#pixels i[data-m="${m}"]`).forEach(e => e.classList.add("col-hl"));
    document.querySelectorAll(`#pixels i[data-d="${d}"]`).forEach(e => e.classList.add("row-hl"));
    document.getElementById("pixels").children[m]?.querySelector(".month-title")?.classList.add("hl");
    document.querySelector(`.days>span:nth-child(${+d + 1})`)?.classList.add("hl");
    document.getElementById("grid-area").classList.add("has-selection");
}

// Long-press precision selection: after holding a pixel for LONG_PRESS_MS,
// subsequent pointer movement shifts the selected cell by a fraction of
// the distance moved, allowing fine-grained cell-by-cell selection.
const LONG_PRESS_MS = 350;
const PRECISION = 0.25;
let drag = null;

function pixelAt(m, d) {
    return document.querySelector(`#pixels i[data-m="${m}"][data-d="${d}"]`);
}

function initPixelInput() {
    const grid = document.getElementById("pixels");

    grid.addEventListener("pointerdown", e => {
        const el = e.target.closest("i[data-m]");
        if (!el) return;

        selectCell(el);
        drag = {
            el,
            m: +el.dataset.m,
            d: +el.dataset.d,
            active: false,
            ax: e.clientX,
            ay: e.clientY,
            lx: e.clientX,
            ly: e.clientY,
            timer: setTimeout(() => {
                if (!drag) return;
                drag.active = true;
                drag.ax = drag.lx;
                drag.ay = drag.ly;
                drag.el.classList.add("precision");
                document.body.classList.add("precision-drag");
            }, LONG_PRESS_MS),
        };
    });

    window.addEventListener("pointermove", e => {
        if (!drag) return;
        drag.lx = e.clientX;
        drag.ly = e.clientY;
        if (!drag.active) return;

        const dm = Math.round((e.clientX - drag.ax) * PRECISION / pixelSize);
        const dd = Math.round((e.clientY - drag.ay) * PRECISION / pixelSize);

        const tm = Math.max(0, Math.min(GRID_COLS - 1, drag.m + dm));
        let td = Math.max(0, Math.min(GRID_ROWS - 1, drag.d + dd));

        // clamp to an existing cell (months have fewer than 31 days)
        let target = pixelAt(tm, td);
        while (!target && td > 0) target = pixelAt(tm, --td);

        if (target) {
            selectCell(target);
            drag.el.classList.remove("precision");
            target.classList.add("precision");
            drag.el = target;
        }
    });

    const endDrag = () => {
        if (!drag) return;
        clearTimeout(drag.timer);
        document.querySelectorAll("#pixels .precision").forEach(e => e.classList.remove("precision"));
        document.body.classList.remove("precision-drag");
        drag = null;
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);

    grid.addEventListener("contextmenu", e => e.preventDefault());
}

window.addEventListener("resize", fitGrid);
window.addEventListener("load", fitGrid);
if (document.fonts?.ready) document.fonts.ready.then(fitGrid);

function render() {
    const year = getYear();
    const category = getCategory();
    const colors = loadColors(year, category);

    const pixelWrapperElement = document.getElementById("pixels");

    // clear wrapper
    pixelWrapperElement.innerHTML = '';

    // Render calendar.
    const monthNames = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
    [...Array(12)].forEach((_, month) => {
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const monthPixels = [...Array(daysInMonth)].map((_, day) => {
            const dayOfYear = calcDayOfYear(year, month, day);
            const color = colors[dayOfYear] || 0;
            return `<div><i class='clickable pixel overflow-hidden bg-blend-multiply color-${color}' data-color='${color}' data-m='${month}' data-d='${day}'></i></div>`
        }).join("");
        const title = `<div class="month-title text-center">${monthNames[month]}</div>`;
        pixelWrapperElement.insertAdjacentHTML('beforeend', `<div class='d-flex flex-column'>${title}${monthPixels}</div>`);
    });

    document.getElementById("title").innerText = `${year}`;
    let positiveCategory = category;
    while (positiveCategory < 0) { positiveCategory += CATEGORY_SUGGESTIONS.length; }
    document.getElementById("category").innerText = loadCategories(year)[category] ?? `${CATEGORY_SUGGESTIONS[positiveCategory % CATEGORY_SUGGESTIONS.length]}?`;
    document.getElementById("category").dataset.category = category;

    // selection/highlights refer to pixels that were just discarded
    document.querySelectorAll(".hl, .precision").forEach(e => e.classList.remove("hl", "precision"));
    document.getElementById("grid-area").classList.remove("has-selection");

    fitGrid();
}

render();
initPixelInput();

window.render = render;

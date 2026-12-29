"""Build a source inventory and a separate, content-addressed analytical release.

Use the final PDF for numbering and location, with matching TeX for cells.
No models are fitted.
"""
import argparse
import csv
import hashlib
import gzip
import json
import re
from collections import Counter
from datetime import date
from pathlib import Path
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
META = ROOT / "data"
FIGURES = {
    "figure-ttf-price-history": ("price", "TTF", "EUR/MWh"),
    "figure-indexed-futures": ("indices", "All six markets", "10 January 2022 = 100"),
    "figure-gas-supply-indicators": ("buffers", "AGSI and ALSI", "%, GWh/day"),
    "figure-weather-and-generation": ("seasonality", "ERA5, ERA5-Land, ENTSO-E", "degree-days, GWh/day"),
    "figure-conflict-news-shares": ("news", "GDELT", "% of eligible URL-days"),
    "figure-event-window-coverage": ("coverage", "TTF", "source sessions"),
    "figure-ttf-abnormal-returns": ("abnormal", "TTF", "log percentage points"),
    "figure-ttf-henry-hub-paths": ("ttf-hh", "TTF and Henry Hub", "log percentage points"),
    "figure-ttf-nbp-paths": ("ttf-nbp", "TTF and NBP", "log percentage points"),
    "figure-brent-wti-paths": ("brent-wti", "Brent and WTI", "log percentage points"),
    "figure-hac-sensitivity": ("bandwidth", "H1 HAC sensitivity", "log percentage points"),
    "figure-scaled-event-returns": ("historical", "historical_windows.csv", "multiples of preceding dispersion"),
    "figure-physical-coefficients": ("weekly", "weekly physical model", "coefficient-specific units"),
    "figure-annual-forecast-accuracy": ("annual", "mean_scores.csv", "out-of-sample R²"),
    "figure-pre-event-assessment": ("pretrend", "TTF–Henry Hub pre-event assessment", "daily log percentage points"),
    "figure-residual-diagnostics": ("residuals", "daily and weekly baseline residuals", "decimal log returns, correlations"),
}
TEXT_TABLES = {
    "notation", "table-futures-benchmarks", "table-hypothesis-predictions",
    "table-futures-data-sources", "table-hypothesis-contrasts", "table-hac-bandwidths",
    "table-forecast-settings", "table-physical-variable-units", "table-literature-comparison",
}
TAG = re.compile(r"\\begin\{(figure|table|longtable)\}(.*?)\\end\{\1\}", re.S)
TOKEN = re.compile(r"^(?:[-+]?\d+\.?\d*|[-+]?\.\d+)(?:[eE][-+]?\d+)?$")
def digest(b):
    return hashlib.sha256(b).hexdigest()

def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes((json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8"))

def braced(s, start):
    assert s[start] == "{"
    depth = 1
    for i in range(start + 1, len(s)):
        if s[i] in "{}" and s[i - 1] != "\\":
            depth += 1 if s[i] == "{" else -1
            if not depth:
                return s[start + 1:i], i + 1
    raise ValueError("Unbalanced TeX group")

def text(s):
    s = re.sub(r"\\hyperref\[[^]]+\]|\\texttt\b", "", s)
    s = s.replace(r"\break{}", " ")
    s = re.sub(r"\\in\b", "∈", s)
    s = re.sub(r"\\enlargethispage\{[^}]*\}", "", s)
    s = re.sub(r"\\phantom\{(?:[^{}]|\{[^{}]*\})*\}", "", s)
    s = re.sub(r"\\flowmark\{(\d+)\}", r" [\1]", s)
    s = re.sub(r"\\textsuperscript\{\\ensuremath\{(.*?)\}\}", r"\\textsuperscript{\1}", s)
    super_map = str.maketrans("0123456789-+", "⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺")
    s = re.sub(r"\\textsuperscript\{([0-9+-]+)\}", lambda m:m[1].translate(super_map), s)
    s = re.sub(r"\\(?:par|strut)\b", " ", s)
    s = s.replace(r"\rightarrow", "→").replace(r"\textless", "<").replace(r"\textgreater", ">")
    s = s.replace(r"\min", "min").replace(r"\lfloor ", "⌊").replace(r"\rfloor", "⌋")
    s = re.sub(r"% WORD-BLOCK[^\n]*", "", s)
    s = re.sub(r"\\(?:newline|linebreak)(?:\{\})?|\\\\", " ", s)
    s = re.sub(r"\\(?:hyperlink|hypertarget|href)\{[^{}]*\}", "", s)
    s = re.sub(r"\\eqref\{([^}]+)\}", lambda m: f"({REFS[m[1]]})", s)
    s = re.sub(r"\\ref\{([^}]+)\}", lambda m: REFS[m[1]], s)
    s = re.sub(r"\\(?:shortstack|makecell)(?:\[[^\]]*\])?", "", s)
    s = s.replace(r"\textsuperscript{2}", "²").replace(r"\textsuperscript{3}", "³")
    for a,b in {r"\%":"%",r"\&":"&",r"\_":"_",r"\$":"$",r"\,":" ",r"\;":" ",r"\ ":" ",r"\times":"×",r"\div":"÷",r"\leq":"≤",r"\geq":"≥",r"\approx":"≈",r"\Delta":"Δ",r"\tau":"τ",r"\mu":"μ",r"\alpha":"α",r"\beta":"β",r"\chi":"χ",r"\pm":"±",r"\sum":"Σ",r"\vert":"|",r"\textendash":"–",r"\textemdash":"—",r"\S":"§","---":"—","--":"–","~":" "}.items():
        s=s.replace(a,b)
    s=re.sub(r"\\(?:textbf|textit|emph|ensuremath|mathrm|text|mbox|operatorname|mathbf|boldsymbol|hat|overline|textnormal|textasciitilde|protect|raggedright|RaggedRight|arraybackslash)\b","",s)
    # Protect literal set delimiters while removing TeX grouping braces.
    s=s.replace(r"\{","\ufff0").replace(r"\}","\ufff1")
    s=s.replace("$","").replace("{","").replace("}","").replace(r"\(","").replace(r"\)","")
    s=s.replace("\ufff0","{").replace("\ufff1","}").replace("R^2","R²").replace("χ^2","χ²")
    return " ".join(s.split()).strip()

def split_cells(s):
    rows, row, buf, depth, i = [], [], "", 0, 0
    while i < len(s):
        char=s[i]
        if depth==0 and s[i:i+2]==r"\\":
            row.append(buf.strip()); rows.append(row); row=[]; buf=""; i+=2; continue
        if char=="&" and depth==0 and (not i or s[i-1]!="\\"):
            row.append(buf.strip());buf=""
        else:
            buf+=char
            if char in "{}" and (not i or s[i-1]!="\\"):
                depth += 1 if char=="{" else -1
        i+=1
    if buf.strip() or row:
        row.append(buf.strip());rows.append(row)
    return rows

def expand_cells(row, columns=()):
    cells=[]
    for cell in row:
        cell=cell.strip()
        m=re.match(r"\\multicolumn\{(\d+)\}",cell)
        if m:
            _,j=braced(cell,m.end())
            val,_=braced(cell,j)
            start = len(cells)
            for col in range(start, start + int(m[1])):
                # Model-level statistics span the estimate and p-value cells
                # in print. A shared fit statistic has no coefficient p-value.
                is_p = columns and col > start and columns[col].endswith(" · p")
                cells.append("" if is_p else text(val))
        else:
            cells.append(text(cell))
    return cells

def parse_panel(block):
    if r"\endhead" in block:
        head=block.split(r"\endfirsthead")[0]
        block=head+block.split(r"\endhead")[-1]
    if r"\toprule" in block:
        block=block.split(r"\toprule",1)[1]
    else:
        return None
    block=re.sub(r"(?m)^\s*%[^\n]*", "", block)
    block=re.sub(r"\\(?:c?midrule)(?:\([^)]*\))?\{[\d-]+\}", "", block)
    block=re.sub(r"\\(?:endfoot|endlastfoot|bottomrule|toprule|addlinespace)(?:\[[^\]]*\])?", "", block)
    block=re.sub(r"\\end\{(?:tabular\*?|tabularx|longtable)\}.*","",block,flags=re.S)
    # First midrule separates composite headers from observations.
    header,sep,body=block.partition(r"\midrule")
    rows=[expand_cells(r) for r in split_cells(header) if any(c.strip() for c in r)]
    if not sep or not rows:
        return None
    heading=None
    if len(rows)>1 and len(rows[0])>1 and len(set(rows[0]))==1:
        # A heading spanning all columns belongs in the panel selector.
        heading=rows.pop(0)[0]
    elif len(rows)==1 and len(rows[0])>1 and len(set(rows[0]))==1 and r"\midrule" in body:
        heading=rows[0][0]
        header,_,body=body.partition(r"\midrule")
        rows=[expand_cells(r) for r in split_cells(header) if any(c.strip() for c in r)]
    width=max(len(r) for r in rows)
    columns=[]
    for i in range(width):
        labels=list(dict.fromkeys(r[i] for r in rows if i<len(r) and r[i]))
        columns.append(" · ".join(labels) or "Measure")
    body=re.sub(r"\\midrule(?:\[[^\]]*\])?", "", body)
    body=re.sub(r"\\(?:caption)(?:\[\])?\{[^{}]*\}(?:\\label\{[^}]+\})?", "", body)
    out=[]
    for r in split_cells(body):
        cells=expand_cells(r, columns)
        if not any(cells):continue
        if len(cells)>width:
            raise ValueError(f"Too many cells in {cells!r} / {columns!r}")
        if len(set(cells))==1 and len(cells)>1 and cells[0].startswith("Panel "):cells=[cells[0]]
        out.append(cells+[""]*(width-len(cells)))
    return {"columns":columns,"rows":out,**({"heading":heading} if heading else {})} if out else None

def panels(block, typ):
    # A two-line cell can contain its own tabular in the source.
    block = re.sub(r"\\begin\{tabular\}\[t\]\{@\{\}l@\{\}\}(.*?)\\end\{tabular\}",
                   lambda m: m[1].replace(r"\\", " "), block, flags=re.S)
    block = re.sub(r"(?m)^[ \t]*\\(?:noalign\{|contractseparator\b).*?$", "", block)
    block = re.sub(r"\\rule(?:\[[^\]]*\])?\{0pt\}\{[^}]*\}", "", block)
    chunks=[block] if typ=="longtable" else [m[2] for m in re.finditer(r"\\begin\{(tabular\*?|tabularx)\}(.*?)\\end\{\1\}",block,re.S)]
    return [p for c in chunks if (p:=parse_panel(c))]

def pdf_list(pdf_text, word):
    body=pdf_text.split("List of "+word+"\n")[-1]
    end="List of Tables" if word=="Figures" else "Abbreviations and notation"
    body=body.split(end)[0]
    return re.findall(r"(?:^|[\n\f])([1-9A-G]\.\d+)\s",body)

def release(path, key, obj):
    data=json.dumps(obj,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode("utf-8")
    sha=digest(data); name=f"{key}-{sha[:16]}.json.gz"
    path.mkdir(parents=True,exist_ok=True)
    target=path/name
    if not target.exists():
        target.write_bytes(gzip.compress(data, compresslevel=8, mtime=0))
    elif gzip.decompress(target.read_bytes()) != data:
        raise ValueError(f"Existing release failed integrity check: {name}")
    return {"file":name,"sha256":sha,"bytes":len(data)}

# Non-exhibit cross-references in the published PDF.
PUBLISHED_REFS = {
    "ref_yahoo_TTF": "n.d.-e", "ref_yahoo_NG": "n.d.-d",
    "ref_nbp_dataset": "n.d.-d", "ref_yahoo_JKM": "n.d.-c",
    "ref_yahoo_BZ": "n.d.-a", "ref_yahoo_CL": "n.d.-b",
    "sec:pre-event-bootstrap": "5.7.2",
    "eq:ttf-compounded-event-gain": "19",
    "sec:futures-price-preparation": "4.2", "sec:sampleflow-forecast-timing": "5.9.1",
}
REFS={}

def caption_page(pages, kind, number, caption):
    if number == "notation":
        return next(i+1 for i,p in enumerate(pages) if "Abbreviations and notation" in p and "Autocorrelation function" in p)
    tag = re.compile(r"\b" + kind.title() + " " + re.escape(number) + r"\s*:")
    candidates = [(i+1, p[m.end():]) for i,p in enumerate(pages) for m in tag.finditer(p)]
    if len(candidates) == 1:
        return candidates[0][0]
    # A citation can end with a colon at a line break before an equation.
    # Require caption text to distinguish that case from an exhibit heading.
    normal = lambda s: re.sub(r"[\W_]+", "", s.casefold())
    prefix = normal(text(caption))[:24]
    return next(page for page,following in candidates if normal(following).startswith(prefix))

def block_notes(block):
    notes = [
        text(value) for value in re.findall(
            r"\{\\small(?:\\microtypesetup\{[^{}]*\})?\\setstretch\{[\d.]+\}\s*(.*?)\\par\}",
            block, re.S)
    ]
    return notes + ["["+n+"] "+text(value) for n,value in re.findall(r"(?m)^\\flownote\{(\d+)\}\s*(.+)$",block)]

def labelled_panels(slug, blocks, caption):
    out = []
    split_blocks = []
    for typ, block in blocks:
        if slug == "table-primary-window-sensitivity":
            heads = list(re.finditer(r"\{\\small\\bfseries Panel [A-F]\.", block))
            if len(heads) > 1:
                positions = [0, *(h.start() for h in heads[1:]), len(block)]
                split_blocks.extend((typ, block[a:b]) for a, b in zip(positions, positions[1:]))
                continue
        split_blocks.append((typ, block))
    for typ, block in split_blocks:
        group = panels(block, typ)
        notes = block_notes(block)
        heading = re.search(r"\{\\small\\bfseries (Panel [A-F].*?)\\par\}", block, re.S)
        if heading and len(group) == 1:
            group[0]["heading"] = text(heading[1])
        elif not out and len(group) == 1 and " — Panel A" in caption:
            group[0]["heading"] = caption.split(" — ", 1)[1]
        for panel in group:
            out.append({**panel, "notes": notes.copy()})

    if slug == "table-absolute-car-gaps":
        original = out[0]
        rows = original["rows"]
        cut = next(i for i,row in enumerate(rows) if row[0].startswith("Common-sample returns"))
        out[:1] = [
            {**original, "heading": "H3 contrast", "rows":rows[:cut]},
            {"heading":"Common-sample market components", "columns":rows[cut], "rows":rows[cut+1:], "notes":original["notes"]},
        ]
    elif slug == "table-physical-data-coverage":
        out[0]["heading"] = "Physical data and coverage"
        out[1]["heading"] = "Forecast origins affected"
    elif slug in {"table-primary-window-sensitivity", "table-hdd-timing"}:
        # Panel B spans two pages in the sensitivity results. Only one panel belongs in the selector.
        if slug == "table-primary-window-sensitivity" and out[1].get("heading") == out[2].get("heading"):
            assert out[1]["heading"].startswith("Panel B.") and out[1]["columns"] == out[2]["columns"]
            out[1]["rows"].extend(out.pop(2)["rows"])
        for panel in out:
            if slug == "table-hdd-timing" or panel.get("heading", "").startswith("Panel F."):
                for row in panel["rows"]:
                    for i in ([2] if slug == "table-hdd-timing" else [3, 5]):
                        row[i] = re.sub(r",\s*", ", ", row[i])
    elif slug == "table-bcom-market-model":
        for panel in out:
            panel["heading"] = panel["heading"].replace(",", ", ")
        for row in out[1]["rows"]:
            row[4] = row[4].replace(",", ", ")
    elif slug == "table-contract-treatment-returns":
        # The final line of panel A spans three cells and is a comparison
        # between the preceding rows, not another daily return.
        change = out[0]["rows"].pop()
        assert len(set(change[:-1])) == 1 and change[0].startswith("Change in the 28 February")
        out[0]["notes"].append(f"{change[0]}: {change[-1]}.")
    elif slug in {"table-weekly-baseline","table-daily-baseline"}:
        panel, = out
        rows = []
        for row in panel["rows"]:
            if len(set(row)) == 1:
                panel["notes"].append(row[0] + ".")
            else:
                rows.append(row)
        panel["rows"] = rows
    elif slug in {"table-futures-data-sources", "table-pinball-loss"}:
        # Repeat the provider or method so the rows remain meaningful after sorting.
        rows = out[0]["rows"]
        for i, row in enumerate(rows):
            if i and not row[0]:
                row[0] = rows[i-1][0]
    elif slug == "table-annual-interval-coverage":
        for panel, letter, title in zip(out, "AB", ("Annual coverage and interval scores", "Pooled calibration")):
            panel["heading"] = f"Panel {letter}. {title}"
            panel["columns"] = [c.removeprefix(f"Panel {letter} · ") for c in panel["columns"]]
    elif slug == "table-sample-flow":
        panel, = out
        rows = []
        section = None
        for row in panel["rows"]:
            if row[0].startswith("Panel ") and not any(row[1:]):
                section = row[0]
            elif len(set(row)) == 1:
                panel["notes"].insert(0, f"{section}. {row[0]}")
            else:
                assert section, row
                rows.append([section, *row])
        panel["columns"].insert(0, "Section")
        panel["rows"] = rows
    elif slug in {"table-daily-news-effects","table-weekly-news-effects"}:
        for panel in out:
            for i,row in enumerate(panel["rows"]):
                if not row[0] and any(c.startswith("[") for c in row[1:]):
                    row[0] = panel["rows"][i-1][0] + " · 95% confidence interval"
    return out

def compile_catalog(tex_file,pdf_file,release_dir):
    REFS.clear()
    REFS.update(PUBLISHED_REFS)
    src=tex_file.read_text(encoding="utf-8-sig")
    reader=PdfReader(str(pdf_file))
    pages=[page.extract_text() or "" for page in reader.pages]
    full="\f".join(pages)
    ids={"figure":pdf_list(full,"Figures"),"table":pdf_list(full,"Tables")}
    counts=Counter()
    records=[]
    last=None
    blocks_to_check=[]
    for m in TAG.finditer(src):
        typ,block=m[1],m[2]
        captions=list(re.finditer(r"\\caption(?:\[[^\]]*\])?\{",block))
        if typ=="table" and len(captions)>1:
            splits=[0]
            for left,right in zip(captions,captions[1:]):
                next_table=re.search(r"\\begin\{tabular(?:x|\*)?\}",block[left.end():right.start()])
                if not next_table: raise ValueError("Missing second tabular")
                splits.append(left.end()+next_table.start())
            splits.append(len(block))
            blocks_to_check.extend((typ,block[a:b]) for a,b in zip(splits,splits[1:]))
        else:
            blocks_to_check.append((typ,block))
    for typ,block in blocks_to_check:
        cap=re.search(r"\\caption(?:\[[^\]]*\])?\{",block)
        if not cap:
            if typ=="longtable":
                records.append(("table","notation","Abbreviations and notation","notation",[(typ,block)]))
            continue
        captext,end=braced(block,cap.end()-1)
        if captext=="(continued)" and r"\ContinuedFloat" in block:
            last[4].append((typ,block));continue
        kind="figure" if typ=="figure" else "table"
        number=ids[kind][counts[kind]]
        counts[kind]+=1
        lab=re.search(r"\\label\{([^}]+)\}",block[end:])
        assert lab,captext
        REFS[lab[1]]=number
        last=(kind,number,captext,lab[1],[(typ,block)])
        records.append(last)
    assert all(counts[k]==len(v) for k,v in ids.items()),(counts,ids)
    # The PDF cannot recreate the app-only views. Keep their definitions and data.
    def saved(name, default):
        path = META / name
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default

    # LaTeX labels identify the same exhibit even when its printed number changes.
    exhibits = json.loads((META / "exhibit-ids.json").read_text(encoding="utf-8"))
    by_label = {item["latexLabel"]: slug for slug, item in exhibits.items()}
    aliases = {item["legacyId"]: slug for slug, item in exhibits.items()}
    if len(by_label) != len(exhibits) or len(aliases) != len(exhibits):
        raise ValueError("Duplicate exhibit label or legacy ID")
    previous = {aliases.get(c["id"], c["id"]): c for c in saved("coverage.json", [])}
    previous_text = saved("context.json", {})
    manuscript = saved("manuscript.json", {})
    pdf_sha, tex_sha = digest(pdf_file.read_bytes()), digest(tex_file.read_bytes())
    same_release = manuscript.get("sha256") == pdf_sha and manuscript.get("texSha256") == tex_sha
    def read_payload(entry):
        if "blob" not in entry:
            return previous_text.get(entry["id"])
        ref = entry["blob"]
        data = gzip.decompress((META / "releases" / ref["file"]).read_bytes())
        if digest(data) != ref["sha256"]:
            raise ValueError("Incorrect checksum for " + entry["id"])
        return json.loads(data)

    contexts={}; coverage=[]
    for kind,no,caption,label,blocks in records:
        if no == "notation":
            slug, tab = "notation", "eda"
        else:
            slug = by_label.get(label)
            if not slug or not slug.startswith(kind + "-"):
                raise ValueError(f"Missing {kind} ID for {label}")
            tab = exhibits[slug]["tab"]
        page=caption_page(pages, kind, no, caption)
        if kind=="figure":
            view,source,units=FIGURES[slug]
        else:
            view="table";source="Manuscript table transcription"; units="As labelled in the original columns and notes"
            if slug == "table-cme-price-matches":
                units = "EUR/MWh"
        entry={"id":slug,"kind":kind,"number":no,"caption":text(caption).replace("H5's", "H5’s"),"tab":tab,"view":view,"source":source,"units":units,
               "origin":{"latexLabel":label,"pdfPage":page},"assets":re.findall(r"\\(?:includegraphics(?:\[[^\]]*\])?|centredplotaxes)\{([^}]+)\}"," ".join(b for t,b in blocks)),
               "route":"/analysis/"+tab+"?result="+slug,"exports":["csv","xlsx"]}
        if kind=="table":
            pp=labelled_panels(slug, blocks, entry["caption"])
            if not pp:raise ValueError("No readable panels in "+no)
            entry["panelTitles"]=[p.get("heading","Panel "+chr(65+i)) for i,p in enumerate(pp)]
            if slug == "table-bcom-market-model":
                entry["panelTitles"] = ["Panel A. Market models", "Panel B. Cumulative estimates"]
            # Keep shared notes once and put continuation-specific notes on
            # the individual panel, including an explicitly empty note list.
            notes=pp[0]["notes"]
            if all(p["notes"]==notes for p in pp):
                for p in pp:
                    del p["notes"]
            else:
                notes=[]
            if slug == "table-pinball-loss" and not any("cross" in note.lower() for panel in pp for note in panel.get("notes",notes)):
                notes.append("Before reordering, the linear quantiles crossed on 4 of 898 dates without news and 2 of 898 with news. The quantile forest had no crossings.")
            payload={"title":entry["caption"].split(" — Panel A")[0],"panels":pp,"notes":notes}
            # The app keeps additional rows, precision and explanatory notes.
            # Only reuse them for the exact release from which they were verified.
            if same_release and slug in previous:
                retained = read_payload(previous[slug])
                if retained and len(retained["panels"]) == len(pp):
                    for panel, original in zip(pp, retained["panels"]):
                        if "heading" in panel:
                            original["heading"] = panel["heading"]
                    payload.update(panels=retained["panels"], notes=retained["notes"])
            entry["panels"]=len(pp)
            if slug in TEXT_TABLES: contexts[slug]=payload
            else: entry["blob"]=release(release_dir,slug,payload)
        coverage.append(entry)
    for key, extra in previous.items():
        if extra["number"] is not None:
            continue
        if key in previous_text:
            contexts[key] = previous_text[key]
        elif "blob" in extra:
            extra["blob"] = release(release_dir, key, read_payload(extra))
        coverage.append(extra)
    if same_release:
        order = {key: i for i, key in enumerate(previous)}
        coverage.sort(key=lambda c: order.get(c["id"], len(previous)))
        contexts = {c["id"]:contexts[c["id"]] for c in coverage if c["id"] in contexts}
    save(META/"coverage.json",coverage);save(META/"context.json",contexts)
    save(META/"manuscript.json",{"title":"The Russian Invasion of Ukraine and European Energy Futures Prices: Event-Study Evidence from Gas and Oil Markets, 2018–2024","sha256":pdf_sha,"texSha256":tex_sha,"pages":len(pages),"numberedFigures":counts["figure"],"numberedTables":counts["table"],"additionalTables":["Abbreviations and notation"],"nonAnalyticalGraphics":["University logo on title page","Author declaration"],"verifiedOn":manuscript["verifiedOn"] if same_release else date.today().isoformat()})
    print(dict(counts),"and notation",sum(e.get("panels",0) for e in coverage),"table panels")

if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("--tex",type=Path,required=True);ap.add_argument("--pdf",type=Path,required=True);ap.add_argument("--release-dir",type=Path,required=True)
    args=ap.parse_args();compile_catalog(args.tex,args.pdf,args.release_dir)

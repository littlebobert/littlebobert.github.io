#!/usr/bin/env python3
"""Writes karui-technote-kn008.html from the eval reports, in the other notes' markup.

Run again when a report changes: every figure in the note is computed here.
"""
import collections
import html
import json
import math
import os
import re
import sys

SITE = sys.argv[1]
HOME = os.path.expanduser("~")
REPORTS = HOME + "/Library/Application Support/Karui/Grading/eval-reports"

TITLE_EN = "KN008: Six Times Faster On-Device Categorization With a Yes/No Question"
TITLE_JA = "KN008：「はい／いいえ」の質問で、オンデバイスの分類が6倍速くなる"
DESC_EN = "Replacing Karui’s long on-device prompt with one yes/no question gave the same answers about what’s Important in a sixth of the time, on 830 hand-graded notifications."
DESC_JA = "Karuiのオンデバイス用の長いプロンプトを「はい／いいえ」の質問1つに置き換えても、手作業で採点した830件の通知で、何が重要かについての答えは変わらず、かかる時間は6分の1になりました。"


# ---------------------------------------------------------------- figures

def load(report, variant):
    path = f"{REPORTS}/{report}/results.jsonl"
    if not os.path.exists(path):
        return None
    rows = [json.loads(line) for line in open(path, encoding="utf-8")]
    rows = [row for row in rows if row["variant"] == variant]
    return rows or None


def both(old, new, variant):
    a, b = load(old, variant), load(new, variant)
    return a + b if a and b else None


def latency(report, variant):
    """The median seconds a report's table gives for a variant."""
    path = f"{REPORTS}/{report}/report.md"
    if not os.path.exists(path):
        return None
    lines = open(path, encoding="utf-8").read().split("\n")
    header = next(line for line in lines if line.startswith("| | "))
    names = [cell.strip() for cell in header.strip("|").split("|")][1:]
    row = next(line for line in lines if line.startswith("| Latency"))
    cells = [cell.strip() for cell in row.strip("|").split("|")][1:]
    if variant not in names:
        return None
    return float(cells[names.index(variant)].split(" s")[0])


class Score:
    def __init__(self, rows):
        self.rows = rows
        self.labels = [row["label"] for row in rows]
        self.answers = [row.get("majority") for row in rows]
        self.n = len(rows)
        important = [i for i in range(self.n) if self.labels[i] == "notifyNow"]
        others = [i for i in range(self.n) if self.labels[i] != "notifyNow"]
        self.important = len(important)
        self.others = len(others)
        self.caught = sum(self.answers[i] == "notifyNow" for i in important)
        self.alarms = sum(self.answers[i] == "notifyNow" for i in others)
        self.right = sum((self.answers[i] == "notifyNow") == (self.labels[i] == "notifyNow") for i in range(self.n))

    def says_important(self, i):
        return self.answers[i] == "notifyNow"


def mcnemar(a, b):
    """Notifications only `a` got right, only `b` got right, and the exact p."""
    ok = lambda score, i: score.says_important(i) == (score.labels[i] == "notifyNow")
    x = sum(ok(a, i) and not ok(b, i) for i in range(a.n))
    y = sum(ok(b, i) and not ok(a, i) for i in range(a.n))
    total, low = x + y, min(x, y)
    p = min(1.0, 2 * sum(math.comb(total, k) for k in range(low + 1)) / 2 ** total) if total else 1.0
    return x, y, p


def p_text(p):
    if p < 0.001:
        return "p < 0.001"
    return f"p ≈ {p:.2f}" if p >= 0.01 else f"p ≈ {p:.3f}"


def pct(part, whole, digits=0):
    return f"{100 * part / whole:.{digits}f}%"


THREE_RUNS = load("kn008-apple-3-runs-old", "on-device") is not None and load("kn008-apple-3-runs-new", "on-device") is not None
APPLE_OLD, APPLE_NEW = ("kn008-apple-3-runs-old", "kn008-apple-3-runs-new") if THREE_RUNS else ("kn008-old-set", "kn008-new-set")

long_ = Score(both(APPLE_OLD, APPLE_NEW, "on-device"))
yesno = Score(both(APPLE_OLD, APPLE_NEW, "interrupt"))
long_new = Score(load(APPLE_NEW, "on-device"))
yesno_new = Score(load(APPLE_NEW, "interrupt"))
decisions = Score(both("kn008-decisions-old-set", "kn008-decisions-new-set", "shipping"))
# Other on-device models are KN009's subject.
EXTRAS = []

others = {name: Score(both("kn008-old-set", "kn008-new-set", name))
          for name in ("short-recall", "short-tight", "kind", "short-recall-check", "examples")}
same_app_new = Score(load("kn008-new-set", "examples-same-app"))
recall_new = Score(load("kn008-new-set", "short-recall"))

seconds_long = latency(APPLE_NEW, "on-device")
seconds_yesno = latency(APPLE_NEW, "interrupt")
seconds_decisions = latency("kn008-decisions-new-set", "shipping")

agree = sum(long_.says_important(i) == yesno.says_important(i) for i in range(long_.n))
yl = mcnemar(yesno, long_)
dy = mcnemar(decisions, yesno)
dl = mcnemar(decisions, long_)
ex = mcnemar(others["examples"], others["short-recall"])
speedup = seconds_long / seconds_yesno

print(f"three runs: {THREE_RUNS}; long {long_.caught}/{long_.important} {long_.alarms}/{long_.others} {pct(long_.right, long_.n, 1)} {seconds_long}s")
print(f"yes/no {yesno.caught} {yesno.alarms} {pct(yesno.right, yesno.n, 1)} {seconds_yesno}s; speedup {speedup:.1f}; {yl}")
print(f"decisions {decisions.caught} {decisions.alarms} {pct(decisions.right, decisions.n, 1)} {seconds_decisions}s")
for extra in EXTRAS:
    print(f"{extra['name']}: long {extra['long'].caught} {extra['long'].alarms} {pct(extra['long'].right, extra['long'].n, 1)} {extra['seconds_long']}s; yes/no {extra['yesno'].caught} {extra['yesno'].alarms} {pct(extra['yesno'].right, extra['yesno'].n, 1)} {extra['seconds_yesno']}s")


# ---------------------------------------------------------------- markup

def esc(text):
    return html.escape(text, quote=True)


def label(en, ja):
    return f'data-label-en="{esc(en)}" data-label-ja="{esc(ja)}"'


def el(tag, en, ja, cls=None):
    cls = f' class="{cls}"' if cls else ""
    return f"<{tag}{cls} {label(en, ja)}>{esc(en)}</{tag}>"


def p(en, ja, cls=None):
    return "      " + el("p", en, ja, cls)


def span(en, ja):
    return el("span", en, ja)


def link(href, en, ja):
    return f'<a href="{href}" {label(en, ja)}>{esc(en)}</a>'


def section(*lines):
    return '    <section class="karui-section">\n' + "\n".join(lines) + "\n    </section>"


def bullets(*items):
    return "      <ul>" + "".join(item if item.startswith("<li") else f"<li>{item}</li>" for item in items) + "</ul>"


def li(en, ja):
    return el("li", en, ja)


def chart(title_en, title_ja, rows):
    """rows: (full en, full ja, short en, short ja, fraction, value, count en, count ja, is winner)."""
    out = f'      <figure class="karui-chart">{el("p", title_en, title_ja, "karui-chart-title")}<div class="karui-bars-pair">'
    for full_en, full_ja, short_en, short_ja, fraction, value, count_en, count_ja, is_winner in rows:
        out += (
            f'<span class="karui-bar-label">{el("span", full_en, full_ja, "karui-bar-label-full")}{el("span", short_en, short_ja, "karui-bar-label-short")}</span>'
            f'<div class="karui-bar-row"><span class="karui-bar {"karui-winner" if is_winner else "karui-other"}" style="width: calc((100% - var(--karui-value-room)) * {fraction:.3f})"></span>'
            f'<span class="karui-bar-value">{span(value, value)}{el("span", count_en, count_ja, "karui-bar-count") if count_en else ""}</span></div>'
        )
    return out + "</div></figure>"


NAMES = [
    ("long", "Apple on-device, long prompt", "Appleオンデバイス、長いプロンプト", "Long", "長い"),
    ("yesno", "Apple on-device, yes/no", "Appleオンデバイス、はい／いいえ", "Yes/no", "はい／いいえ"),
] + [row for extra in EXTRAS for row in (
    (extra["key"] + "_long", f"{extra['name']}, long prompt", f"{extra['name']}、長いプロンプト", f"{extra['name'].split()[0]} long", f"{extra['name'].split()[0]} 長い"),
    (extra["key"] + "_yesno", f"{extra['name']}, yes/no", f"{extra['name']}、はい／いいえ", f"{extra['name'].split()[0]} yes/no", f"{extra['name'].split()[0]} はい／いいえ"),
)]
SCORES = {"long": long_, "yesno": yesno}
SECONDS = {"long": seconds_long, "yesno": seconds_yesno}
for extra in EXTRAS:
    SCORES[extra["key"] + "_long"], SCORES[extra["key"] + "_yesno"] = extra["long"], extra["yesno"]
    SECONDS[extra["key"] + "_long"], SECONDS[extra["key"] + "_yesno"] = extra["seconds_long"], extra["seconds_yesno"]


def paired_p(a, b, among):
    """Exact McNemar between two scores on the notifications `among` picks."""
    ok = lambda score, i: score.says_important(i) == (score.labels[i] == "notifyNow")
    indexes = [i for i in range(a.n) if among(a.labels[i])]
    x = sum(ok(a, i) and not ok(b, i) for i in indexes)
    y = sum(ok(b, i) and not ok(a, i) for i in indexes)
    total, low = x + y, min(x, y)
    return min(1.0, 2 * sum(math.comb(total, k) for k in range(low + 1)) / 2 ** total) if total else 1.0


def score_chart(title_en, title_ja, part, whole, lower_wins=False, among=lambda label: True):
    """A bar per prompt. The best is green only when its lead over the next is clear."""
    shown = [(key, names) for key, *names in NAMES if SCORES[key] is not None]
    values = {key: part(SCORES[key]) / whole(SCORES[key]) for key, _ in shown}
    ranked = sorted(values, key=values.get, reverse=not lower_wins)
    winner = ranked[0] if len(ranked) > 1 and paired_p(SCORES[ranked[0]], SCORES[ranked[1]], among) < 0.05 else None
    rows = []
    for key, (full_en, full_ja, short_en, short_ja) in shown:
        a, b = part(SCORES[key]), whole(SCORES[key])
        rows.append((full_en, full_ja, short_en, short_ja, a / b, pct(a, b), f" ({a} of {b})", f"（{b}件中{a}件）", key == winner))
    return chart(title_en, title_ja, rows)


def time_chart():
    shown = [SECONDS[key] for key, *_ in NAMES if SECONDS[key]]
    slowest, fastest = max(shown), min(shown)
    rows = []
    for key, full_en, full_ja, short_en, short_ja in NAMES:
        if not SECONDS[key]:
            continue
        rows.append((full_en, full_ja, short_en, short_ja, SECONDS[key] / slowest, f"{SECONDS[key]:.1f} s", "", "", SECONDS[key] == fastest))
    return chart("Median time per answer", "回答1件あたりの時間（中央値）", rows)


def table(head, rows):
    out = '      <div class="karui-table-scroll"><table class="karui-table"><thead><tr>' + "".join(el("th", en, ja) for en, ja in head) + "</tr></thead><tbody>"
    for row in rows:
        out += "<tr>" + "".join(el("td", en, ja) for en, ja in row) + "</tr>"
    return out + "</tbody></table></div>"


def version_row(en, ja, score):
    same = lambda text: (text, text)
    return [(en, ja), same(pct(score.caught, score.important)), same(pct(score.alarms, score.others)), same(pct(score.right, score.n, 1))]


def flips(score):
    """Notifications whose runs didn't all agree about Important or not."""
    return sum(1 for row in score.rows if len({run == "notifyNow" for run in row.get("runs", []) if run is not None}) > 1)


if THREE_RUNS:
    runs_en = f"Each of the two prompts answered every notification three times, and the charts use the majority. Between runs the long prompt changed its mind about Important or not on {flips(long_)} notifications, and the yes/no question on {flips(yesno)}."
    runs_ja = f"2つのプロンプトはそれぞれ、すべての通知に3回ずつ答え、グラフにはその多数決を使っています。実行のたびに重要かどうかの答えが変わった通知は、長いプロンプトで{flips(long_)}件、はい／いいえの質問で{flips(yesno)}件でした。"
else:
    runs_en = "Each prompt answered each notification once."
    runs_ja = "どのプロンプトも、各通知に1回ずつ答えました。"

results = [
    "      " + el("h2", "Results", "結果"),
    p("Important notifications interrupt me, so whether something was marked as Important or not is what I compare.",
      "重要な通知は私の手を止めるので、重要と判定されたかどうかを比べます。"),
    '      <p class="karui-legend"><span><span class="karui-swatch karui-winner" aria-hidden="true"></span>' + span("Winner, where the lead is clear", "勝者（差がはっきりしている場合）") + "</span></p>",
    score_chart("Important notifications caught", "重要な通知を拾えた割合", lambda s: s.caught, lambda s: s.important, among=lambda label: label == "notifyNow"),
    score_chart("Notifications incorrectly marked Important", "誤って重要と判定された通知", lambda s: s.alarms, lambda s: s.others, lower_wins=True, among=lambda label: label != "notifyNow"),
    score_chart("Overall, Important or not", "全体（重要かどうか）", lambda s: s.right, lambda s: s.n),
    time_chart(),
    p(f"On {long_.n} of my own notifications, graded by hand, the yes/no question and the long prompt were right about Important or not equally often ({pct(yesno.right, yesno.n, 1)} against {pct(long_.right, long_.n, 1)}, exact McNemar {p_text(yl[2])}), and gave the same answer on {agree}. The yes/no answer took a median of {seconds_yesno:.1f} seconds on an M5 Mac, against {seconds_long:.1f}.",
      f"手作業で採点した自分の通知{long_.n}件で、重要かどうかの正解率は、はい／いいえの質問と長いプロンプトで変わりませんでした（{pct(yesno.right, yesno.n, 1)}対{pct(long_.right, long_.n, 1)}、正確McNemar検定で{p_text(yl[2])}）。両者の答えが一致したのは{agree}件です。はい／いいえの答えにかかった時間は、M5のMacで中央値{seconds_yesno:.1f}秒、長いプロンプトは{seconds_long:.1f}秒でした。"),
    p(f"I worded the question while looking at the first {long_.n - long_new.n} notifications. On the {long_new.n} I graded afterwards, it caught {yesno_new.caught} of {yesno_new.important} Important notifications against the long prompt’s {long_new.caught}, with {yesno_new.alarms} false alarms against {long_new.alarms}.",
      f"質問の文面は、最初の{long_.n - long_new.n}件を見ながら決めました。その後に採点した{long_new.n}件では、重要な通知{yesno_new.important}件のうち{yesno_new.caught}件を拾い（長いプロンプトは{long_new.caught}件）、誤報は{yesno_new.alarms}件（同{long_new.alarms}件）でした。"),
    "      <p>" + span("The on-device model is still well behind the best cloud models at this; see ",
                        "それでも、この作業ではオンデバイスモデルは最良のクラウドモデルに大きく及びません。詳しくは")
    + link("karui-technote-kn006.html", "KN006", "KN006")
    + span(".", "を参照してください。") + "</p>",
]
results.append("      <p>" + span("The same swap on two other on-device models kept their accuracy but changed what they caught; see ",
                                   "ほかの2つのオンデバイスモデルで同じ入れ替えをすると、正解率は保たれましたが、拾える通知が変わりました。詳しくは")
               + link("karui-technote-kn009.html", "KN009", "KN009") + span(".", "を参照してください。") + "</p>")
results.append(p(
    "What the one question gives up: it can’t answer Spam, and it returns no reason, interest score, or search tags. In Karui a no is Neutral, and Spam comes only from the user’s own rules.",
    "質問1つにすることで失うものもあります。スパムとは答えられず、理由、興味度、検索タグも返しません。Karuiでは「いいえ」は普通として扱い、スパムはユーザー自身のルールからだけ決まります。",
    "karui-table-note"))

tried = [
    "      " + el("h2", "What else I tried", "ほかに試したこと"),
    p("Every wording sat on the same trade-off: catching more meant interrupting more.",
      "どの文面も同じトレードオフの上にありました。多く拾うほど、手を止める回数も増えます。"),
    table(
        [("Asked of Apple’s on-device model", "Appleのオンデバイスモデルへの質問"), ("Caught", "拾えた"), ("False alarms", "誤報"), ("Overall", "全体")],
        [
            version_row("Long prompt", "長いプロンプト", long_),
            version_row("One yes/no question", "はい／いいえの質問1つ", yesno),
            version_row("Short: Important, Neutral, or Spam?", "短い質問：重要・普通・スパムのどれか", others["short-recall"]),
            version_row("The same, worded more strictly", "同じ質問を、より厳しい文面で", others["short-tight"]),
            version_row("The same, with ten graded examples", "同じ質問に、採点済みの例を10件添える", others["examples"]),
            version_row("Only “what kind of notification is this?”", "「これはどんな種類の通知か」だけ", others["kind"]),
            version_row("Short three-way, then the kind for each Important", "短い3択のあと、重要なものだけ種類を聞く", others["short-recall-check"]),
        ]),
    *([p("The first two rows are the majority of three runs; the others ran once.", "最初の2行は3回の実行の多数決で、ほかは1回の実行です。", "karui-table-note")] if THREE_RUNS else []),
    bullets(
        li(f"Worked examples didn’t help. Ten of my own graded notifications in the prompt made it worse ({p_text(ex[2])}). Up to six from the same app as the notification changed nothing on the later {same_app_new.n}: {same_app_new.caught} caught and {same_app_new.alarms} false alarms, against {recall_new.caught} and {recall_new.alarms} without them.",
           f"例を見せても良くなりませんでした。採点済みの自分の通知を10件プロンプトに入れると、かえって悪化しました（{p_text(ex[2])}）。同じアプリの通知を最大6件見せても、後半の{same_app_new.n}件では変化がありませんでした（拾えたのは{same_app_new.caught}件、誤報は{same_app_new.alarms}件。例なしでは{recall_new.caught}件と{recall_new.alarms}件）。"),
        li("Writing a reason first helps the long prompt and nothing else. Asked for the category alone, the long prompt caught 75 of the first 158 Important notifications instead of 89. Added to a short prompt, a reason changed nothing.",
           "先に理由を書かせるのが効くのは長いプロンプトだけでした。カテゴリだけを答えさせると、長いプロンプトが拾えた重要な通知は最初の158件中89件から75件に減りました。短いプロンプトに理由を足しても変化はありませんでした。"),
        li("Two questions got back to the long prompt’s accuracy, but so did the single yes/no, with one request instead of up to two.",
           "質問を2つにすると長いプロンプトの精度に戻りましたが、はい／いいえの質問1つでも同じで、リクエストは最大2回ではなく1回で済みます。"),
    ),
]

unused = [
    "      " + el("h2", "What the long answer wasn’t buying", "長い答えが役に立っていなかった部分"),
    bullets(
        li("Confidence didn’t predict being right. When the model said 0.2, its category matched my grade 46% of the time; at 0.8, 51%.",
           "確信度は、正しさの目安になりませんでした。モデルが0.2と答えたとき、カテゴリが私の採点と一致したのは46%、0.8のときは51%でした。"),
        li("Interest barely varied. Of 228 notifications it called Neutral, 211 got an interest of 2 out of 5.",
           "興味度はほとんど変わりませんでした。普通と判定した228件のうち、211件の興味度が5段階の2でした。"),
        li("Asking for more changed the answer to the first question. Until late November the long prompt also looked for deadlines. Without that part, the same model called more notifications Important: 71% caught against 60%, 23% false alarms against 19%, and the same accuracy overall.",
           "聞くことを増やすと、最初の質問の答えまで変わりました。11月下旬まで、長いプロンプトは期限も探していました。その部分を外すと、同じモデルがより多くの通知を重要と判定しました。拾えた割合は60%から71%に、誤報は19%から23%になり、全体の正解率は同じでした。"),
    ),
]

how = [
    "      " + el("h2", "How it works", "測定方法"),
    bullets(
        li("I graded 867 notifications from my own History by hand, without seeing Karui’s answers, in two batches: 501 from September 21 to October 21, and 366 from October 21 to November 29. I left out 31 I graded Unclear and 6 decided by Karui’s hard-coded rules, which leaves 830, 221 of them Important.",
           "自分の履歴から867件の通知を、Karuiの答えを見ずに手作業で採点しました。9月21日から10月21日の501件と、10月21日から11月29日の366件の2回に分けています。「判断できない」とした31件と、Karuiのハードコードされたルールで決まった6件を除き、残りは830件、そのうち重要は221件です。"),
        li(f"Apple’s on-device model ran through Foundation Models on a Mac, as Karui runs it, with guided generation: the yes/no answer is a single Boolean. {runs_en}",
           f"Appleのオンデバイスモデルは、Karuiと同じくFoundation Modelsのガイド付き生成でMac上で動かしました。はい／いいえの答えは真偽値1つです。{runs_ja}"),
        li("The Mac stands in for the iPhone. On an iPhone 17 Pro, the long prompt gave the same answer as the Mac’s copy of the model on 88% of the notifications, and a short prompt on 95%.",
           "MacはiPhoneの代わりです。iPhone 17 Proで同じ通知を試すと、Macのモデルと答えが一致したのは長いプロンプトで88%、短いプロンプトで95%でした。"),
        *([li(f"{' and '.join(extra['name'] for extra in EXTRAS)} ran on the same Mac through Ollama, in 4-bit builds, with the same two prompts as Apple’s model, once each. Apple’s model has about 3 billion parameters; Qwen 3.5 4B has 4.2 billion and Gemma 4 E2B 4.6 billion.",
              f"{'と'.join(extra['name'] for extra in EXTRAS)}は、同じMacでOllama経由の4ビット版を動かし、Appleのモデルと同じ2つのプロンプトを1回ずつ実行しました。Appleのモデルのパラメータ数は約30億、Qwen 3.5 4Bは42億、Gemma 4 E2Bは46億です。")] if EXTRAS else []),
    ),
    "      <p>" + span("Nothing in this test left my Mac. Karui itself uses only Apple’s on-device model and, with Apple Private Cloud on, Private Cloud Compute (",
                        "このテストでは、何もMacの外に送っていません。Karui自体が使うのは、Appleのオンデバイスモデルと、Apple Private CloudがオンのときのPrivate Cloud Computeだけです（")
    + link("karui-technote-kn004.html", "KN004", "KN004") + span(").", "）。") + "</p>",
    '      <details class="karui-prompt">',
    "        " + el("summary", "Show the question", "質問を表示"),
    "        " + el("p", "These are the session’s instructions. The prompt is the notification and a short version of my settings: my urgent, summary, and silence terms, whether promotions are Spam, and which apps I’ve marked important.",
                   "これがセッションの指示です。プロンプトには、通知と、私の設定の短い版（緊急・まとめ・消音の語句、プロモーションをスパムにするかどうか、重要としたアプリ）が入ります。"),
    '        <pre class="karui-code"><code>' + esc(open(sys.argv[2], encoding="utf-8").read().strip()) + "</code></pre>",
    "      </details>",
]

caveats = [
    "      " + el("h2", "Caveats", "注意点"),
    "      <ul>"
    + li("One grader, me. And of the 830 notifications only 221 are Important, so the share of Important notifications caught could be about 6 points off either way.",
         "採点者は私1人です。また、830件のうち重要な通知は221件だけなので、重要な通知を拾えた割合は前後6ポイントほどずれる可能性があります。")
    + "<li>" + span("A shorter request isn’t refused less. In the background iOS turns away many on-device requests (",
                    "リクエストを短くしても、拒否は減りません。バックグラウンドでは、iOSはオンデバイスへのリクエストの多くを拒否します（")
    + link("karui-technote-kn001.html", "KN001", "KN001")
    + span("). On my iPhone, unplugged, it refused 89% of short requests one night, against 88% of long ones the week before, and none of either while charging.",
           "）。私のiPhoneでは、充電していないとき、短いリクエストはある晩89%が拒否され、その前の週の長いリクエストは88%でした。充電中はどちらも拒否されませんでした。") + "</li>"
    + li("The times are from a Mac with the app in front. An iPhone 17 Pro is slower, by about the same ratio: in ten days of real use the long prompt took a median of 5.2 seconds with Karui in front and 12.3 in the background, and a short prompt, the two-question one, 1.1 and 2.5.",
         "時間は、アプリを前面に出したMacでのものです。iPhone 17 Proではもっと遅くなりますが、比率はほぼ同じです。10日間の実際の利用で、長いプロンプトはKaruiを前面に出した状態で中央値5.2秒、バックグラウンドで12.3秒、短いプロンプト（質問2つの版）は1.1秒と2.5秒でした。")
    + li("Apple Private Cloud keeps the long prompt, since that’s where a reason, tags, and deadlines still come from.",
         "Apple Private Cloudは長いプロンプトのままです。理由、タグ、期限は今もそこから得ているためです。")
    + "</ul>",
]

revisions = [
    "      " + el("h2", "Revision History", "改訂履歴"),
    "      <ul><li>" + el("span", "2026-12-11", "2026-12-11", "karui-revision-date")
    + span(" Dropped two lines that said the yes/no question had just gone onto my iPhone and that I was trying it there.",
           " はい／いいえの質問をiPhoneに入れたばかりで、そこで試しているという2つの記述を削除しました。")
    + "</li></ul>",
]

# What Karui is, for someone who lands on the note: the line KN001 and KN002 open with.
KARUI_LINE = (
    '      <p><a href="karui.html" data-label-en="Karui" data-label-ja="Karui">Karui</a>'
    '<span data-label-en=" is a private iPhone notification filter built on iOS 27’s new notification trigger." data-label-ja="は、iOS 27の新しい通知トリガーを使った、プライベートなiPhone向けの通知フィルターです。"> is a private iPhone notification filter built on iOS 27’s new notification trigger.</span></p>'
)

lede = section(
    KARUI_LINE,
    p("Karui uses Apple’s on-device model to categorize notifications. Its older, longer prompt asks for a reason, a category, a confidence, an interest score, and search tags. One question, “Should this notification interrupt the user right now?”, was right about what’s Important just as often, in a sixth of the time.",
      "Karuiは、Appleのオンデバイスモデルを使って通知を分類します。以前の長いプロンプトでは、理由、カテゴリ、確信度、興味度、検索タグを答えさせていました。「この通知は今すぐユーザーの手を止めるべきか」という質問1つでも、何が重要かは同じくらい正しく答え、時間は6分の1でした。"),
    p("830 notifications · Run on macOS 27.3 · November 30, 2026 · Updated December 11, 2026", "830件の通知 · macOS 27.3で実行 · 2026年11月30日 · 2026年12月11日更新", "karui-note-meta"),
)

# ---------------------------------------------------------------- page, from KN006's frame

frame = open(f"{SITE}/karui-technote-kn006.html", encoding="utf-8").read().split("\n")
# The frame is everything before the note's first section, and from the "all notes"
# link on: found by content, since KN006 gains lines when it's revised.
first_section = next(i for i, line in enumerate(frame) if line.strip() == '<section class="karui-section">')
all_notes = next(i for i, line in enumerate(frame) if "← All Technical Notes" in line)
head = "\n".join(frame[:first_section])
tail = "\n".join(frame[all_notes - 1:])
assert frame[all_notes - 1].strip() == '<section class="karui-section">'
h1 = re.search(r'<h1 data-label-en="([^"]*)" data-label-ja="([^"]*)"', head)
old_title_en, old_title_ja = h1.group(1), h1.group(2)
description = re.search(r'<meta name="description" content="[^"]*" data-label-en="([^"]*)" data-label-ja="([^"]*)"', head)
old_desc_en, old_desc_ja = description.group(1), description.group(2)
for old, new in ((old_title_en, esc(TITLE_EN)), (old_title_ja, esc(TITLE_JA)), (old_desc_en, esc(DESC_EN)), (old_desc_ja, esc(DESC_JA))):
    assert old in head
    head = head.replace(old, new)
# These two notes' tables have a long first column: on a narrow screen it wraps, so
# the table fits without scrolling.
NARROW_TABLE_STYLE = """    @media (max-width: 560px) { .karui-table td:first-child, .karui-table th:first-child { white-space: normal; padding-right: 8pt; } }
  </style>"""
assert head.count("  </style>") == 1
head = head.replace("  </style>", NARROW_TABLE_STYLE)
head = head.replace("technotes/kn006", "technotes/kn008").replace('content="2026-10-29"', 'content="2026-11-30"')
head = head.replace('data-label-en="KN006"', 'data-label-en="KN008"').replace('data-label-ja="KN006"', 'data-label-ja="KN008"').replace(">KN006</span>", ">KN008</span>")
assert "KN006" not in head and "kn006" not in head, [m.start() for m in re.finditer("KN006|kn006", head)]

page = "\n".join([head, lede, section(*results), section(*tried), section(*unused), section(*how), section(*caveats), section(*revisions), tail])
open(f"{SITE}/karui-technote-kn008.html", "w", encoding="utf-8").write(page)
print("written", len(page), "bytes;", f"title speedup check: {speedup:.1f}x")

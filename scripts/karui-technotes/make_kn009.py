#!/usr/bin/env python3
"""Writes karui-technote-kn009.html from the eval reports, in the other notes' markup.

Run again when a report changes: every figure in the note is computed here, except
Bonsai's times and the download sizes, which are set by hand below. Qwen's and Gemma's
three-run reports are used once both of a model's sets have them.
"""
import html
import json
import math
import os
import re
import sys

SITE = sys.argv[1]
HOME = os.path.expanduser("~")
REPORTS = HOME + "/Library/Application Support/Karui/Grading/eval-reports"

TITLE_EN = "KN009: Apple’s On-Device Model Catches More Important Notifications Than Three Larger Open Models"
TITLE_JA = "KN009：Appleのオンデバイスモデルは、より大きなオープンモデル3つよりも多くの重要な通知を拾う"
DESC_EN = "Qwen 3.5 4B, Gemma 4 E2B and Bonsai 2 4B, on the same 830 hand-graded notifications and with Karui’s own prompts, each caught fewer Important notifications than Apple’s on-device model. Two of them were more accurate overall, by raising fewer false alarms."
DESC_JA = "Qwen 3.5 4B、Gemma 4 E2B、Bonsai 2 4Bを、手作業で採点した同じ830件の通知とKaruiのプロンプトで試しました。重要な通知を拾えた数は、どれもAppleのオンデバイスモデルに及びませんでした。そのうち2つは、誤報が少ないぶん、全体ではより正確でした。"


# ---------------------------------------------------------------- figures

def exists(report):
    return os.path.exists(f"{REPORTS}/{report}/results.jsonl")


def load(reports, variant):
    rows = []
    for report in reports:
        rows += [row for row in (json.loads(line) for line in open(f"{REPORTS}/{report}/results.jsonl", encoding="utf-8")) if row["variant"] == variant]
    return rows


def latency(report, variant):
    lines = open(f"{REPORTS}/{report}/report.md", encoding="utf-8").read().split("\n")
    names = [cell.strip() for cell in next(line for line in lines if line.startswith("| | ")).strip("|").split("|")][1:]
    cells = [cell.strip() for cell in next(line for line in lines if line.startswith("| Latency")).strip("|").split("|")][1:]
    return float(cells[names.index(variant)].split(" s")[0])


class Score:
    def __init__(self, rows):
        self.rows = rows
        self.labels = [row["label"] for row in rows]
        self.answers = [row.get("majority") for row in rows]
        self.n = len(rows)
        important = [i for i in range(self.n) if self.labels[i] == "notifyNow"]
        others = [i for i in range(self.n) if self.labels[i] != "notifyNow"]
        self.important, self.others = len(important), len(others)
        self.caught = sum(self.answers[i] == "notifyNow" for i in important)
        self.alarms = sum(self.answers[i] == "notifyNow" for i in others)
        self.right = sum((self.answers[i] == "notifyNow") == (self.labels[i] == "notifyNow") for i in range(self.n))
        self.unanswered = sum(answer is None for answer in self.answers)
        # Runs that gave no answer at all, such as a timeout.
        self.timeouts = sum(sum(1 for answer in row["answers"] if answer.startswith("[no decision")) for row in rows)
        self.asked = sum(len(row["answers"]) for row in rows)

    def says_important(self, i):
        return self.answers[i] == "notifyNow"


def paired_p(a, b, among=lambda label: True):
    ok = lambda score, i: score.says_important(i) == (score.labels[i] == "notifyNow")
    indexes = [i for i in range(a.n) if among(a.labels[i])]
    x = sum(ok(a, i) and not ok(b, i) for i in indexes)
    y = sum(ok(b, i) and not ok(a, i) for i in indexes)
    total, low = x + y, min(x, y)
    return min(1.0, 2 * sum(math.comb(total, k) for k in range(low + 1)) / 2 ** total) if total else 1.0


def p_text(p):
    if p < 0.001:
        return "p < 0.001"
    return f"p ≈ {p:.2f}" if p >= 0.01 else f"p ≈ {p:.3f}"


def pct(part, whole, digits=0):
    return f"{100 * part / whole:.{digits}f}%"


def model(key, name, short, parameters_en, parameters_ja, single, triple):
    reports = triple if all(exists(report) for report in triple) else single
    return {
        "key": key, "name": name, "name_ja": "Appleオンデバイス" if key == "apple" else name, "short": short, "parameters_en": parameters_en, "parameters_ja": parameters_ja,
        "runs": 3 if reports is triple else 1,
        "long": Score(load(reports, "on-device")), "yesno": Score(load(reports, "interrupt")),
        "seconds_long": latency(reports[1], "on-device"), "seconds_yesno": latency(reports[1], "interrupt"),
    }


apple = model("apple", "Apple on-device", "Apple", "about 3 billion", "約30億",
              ("kn008-apple-3-runs-old", "kn008-apple-3-runs-new"), ("kn008-apple-3-runs-old", "kn008-apple-3-runs-new"))
apple["runs"] = 3
qwen = model("qwen", "Qwen 3.5 4B", "Qwen", "4.2 billion", "42億",
             ("kn008-qwen-old", "kn008-qwen-new"), ("kn009-qwen-3-runs-old", "kn009-qwen-3-runs-new"))
gemma = model("gemma", "Gemma 4 E2B", "Gemma", "4.6 billion", "46億",
              ("kn008-gemma-e2b-old", "kn008-gemma-e2b-new"), ("kn009-gemma-3-runs-old", "kn009-gemma-3-runs-new"))
bonsai = model("bonsai", "Bonsai 2 4B", "Bonsai", "4.2 billion", "42億",
               ("kn009-bonsai-3-runs-old", "kn009-bonsai-3-runs-new"), ("kn009-bonsai-3-runs-old", "kn009-bonsai-3-runs-new"))
# Bonsai's run went on into the day, with other work on the Mac slowing its answers.
# Its times are the medians of the answers it gave overnight, the Mac otherwise idle
# as it was for the others (699 long-prompt answers and 696 yes/no, from the eval
# cache's own timings); the reports' medians over the whole run are 5.5 s and 1.7 s.
bonsai["seconds_long"], bonsai["seconds_yesno"] = 5.2, 1.6
MODELS = [apple, qwen, gemma, bonsai]
# What each build takes to download, as Ollama lists it.
DOWNLOAD_GB = {"qwen": 3.3, "gemma": 4.6, "bonsai": 1.6}
THREE_RUNS = qwen["runs"] == 3 and gemma["runs"] == 3
# Which of the two are still on one run, for the lines that say the note isn't final.
ONCE = [m for m in (qwen, gemma) if m["runs"] != 3]
BOTH_ONCE = len(ONCE) == 2
ONCE_NAME = "Qwen and Gemma" if BOTH_ONCE else (ONCE[0]["short"] if ONCE else "")
ONCE_NAME_JA = "QwenとGemma" if BOTH_ONCE else ONCE_NAME

for m in MODELS:
    l, y = m["long"], m["yesno"]
    print(f"{m['name']} ({m['runs']} runs): long {l.caught}/{l.important} {l.alarms}/{l.others} {pct(l.right, l.n, 1)} {m['seconds_long']}s, timeouts {l.timeouts}/{l.asked}; yes/no {y.caught} {y.alarms} {pct(y.right, y.n, 1)} {m['seconds_yesno']}s, timeouts {y.timeouts}")

overall_ps = [paired_p(a["long"], b["long"]) for a, b in ((apple, qwen), (apple, gemma), (qwen, gemma))]
# The long prompt. The text says Bonsai leads Apple's model overall, with Qwen and Gemma
# between and apart from neither, and that Apple's catches clearly more than the next two.
bonsai_overall = paired_p(apple["long"], bonsai["long"])
between_ps = [paired_p(a["long"], b["long"]) for a in (qwen, gemma) for b in (apple, bonsai)]
caught_bonsai = paired_p(apple["long"], bonsai["long"], lambda label: label == "notifyNow")
print("long prompt, Apple vs Bonsai overall:", round(bonsai_overall, 4), "| Qwen and Gemma against either:", [round(p, 3) for p in between_ps], "| caught, Apple vs Bonsai:", round(caught_bonsai, 5))
assert bonsai_overall < 0.05 and bonsai["long"].right > max(m["long"].right for m in (apple, qwen, gemma)), "Bonsai no longer leads overall with the long prompt"
assert min(between_ps) >= 0.05, "Qwen or Gemma is now clearly apart from Apple's model or Bonsai"
assert qwen["long"].right == gemma["long"].right, "Qwen and Gemma no longer tie overall"
assert caught_bonsai < 0.05 and apple["long"].caught > max(m["long"].caught for m in (qwen, gemma, bonsai))
BONSAI_LEAD = round(100 * (bonsai["long"].right - apple["long"].right) / apple["long"].n)
caught_gemma = paired_p(apple["long"], gemma["long"], lambda label: label == "notifyNow")
print("overall p:", [round(p, 3) for p in overall_ps], "| caught, Apple vs Gemma:", round(caught_gemma, 5))

# The yes/no question. The text below says who leads overall with it, so it's checked
# here: if a later run changes the order, this stops and the text gets rewritten.
yesno_overall_ps = {(a["key"], b["key"]): paired_p(a["yesno"], b["yesno"]) for a, b in ((apple, qwen), (apple, gemma), (qwen, gemma))}
yesno_caught_qwen = paired_p(apple["yesno"], qwen["yesno"], lambda label: label == "notifyNow")
print("yes/no overall p:", {k: round(v, 4) for k, v in yesno_overall_ps.items()}, "| caught, Apple vs Qwen:", round(yesno_caught_qwen, 5))
assert yesno_overall_ps[("apple", "qwen")] < 0.05 and qwen["yesno"].right > apple["yesno"].right, "Qwen no longer leads overall with the yes/no question"
assert yesno_caught_qwen < 0.05 and apple["yesno"].caught > max(m["yesno"].caught for m in (qwen, gemma, bonsai)), "Apple no longer catches the most with the yes/no question"
assert qwen["yesno"].right > max(m["yesno"].right for m in (apple, gemma, bonsai)), "Qwen no longer has the best overall figure with the yes/no question"
assert bonsai["yesno"].caught < bonsai["long"].caught
yesno_qwen_bonsai = paired_p(qwen["yesno"], bonsai["yesno"])
assert yesno_qwen_bonsai >= 0.05 and bonsai["yesno"].right > max(m["yesno"].right for m in (apple, gemma)), "Qwen's lead over Bonsai with the yes/no question is now clear, or Bonsai is no longer second"
QWEN_LEAD = round(100 * (qwen["yesno"].right - apple["yesno"].right) / apple["yesno"].n)
# How far each model's overall accuracy moved between the prompts, in points.
MOVED = max(abs(m["yesno"].right - m["long"].right) / m["long"].n * 100 for m in MODELS)
assert MOVED < 3, MOVED
SPEEDUP = {m["key"]: m["seconds_long"] / m["seconds_yesno"] for m in MODELS}
assert 5.5 <= SPEEDUP["apple"] < 7 and 3.5 <= SPEEDUP["qwen"] < 4.5 and 2.5 <= SPEEDUP["gemma"] < 3 and 3 <= SPEEDUP["bonsai"] < 3.5, SPEEDUP
ALARM_RATIO = qwen["yesno"].alarms / apple["yesno"].alarms
assert 0.45 <= ALARM_RATIO <= 0.55, ALARM_RATIO

# A model smaller than Apple's, kept out of the charts: its own section answers the
# question the note used to leave open. The 8-bit build is the one the text leads
# with; the 4-bit build, which caught fewer, gets a sentence.
lfm3 = model("lfm3", "LFM3 1.7B", "LFM3", "1.7 billion", "17億",
             ("kn009-lfm3-q8-3-runs-old", "kn009-lfm3-q8-3-runs-new"), ("kn009-lfm3-q8-3-runs-old", "kn009-lfm3-q8-3-runs-new"))
lfm3_4bit = model("lfm3-4bit", "LFM3 1.7B, 4-bit", "LFM3", "1.7 billion", "17億",
                  ("kn009-lfm3-3-runs-old", "kn009-lfm3-3-runs-new"), ("kn009-lfm3-3-runs-old", "kn009-lfm3-3-runs-new"))
LFM3_GB, LFM3_4BIT_GB = 1.8, 1.1
lfm3_caught = paired_p(apple["long"], lfm3["long"], lambda label: label == "notifyNow")
print(f"LFM3 8-bit: long {lfm3['long'].caught}/{lfm3['long'].important} {lfm3['long'].alarms} {pct(lfm3['long'].right, lfm3['long'].n, 1)}, timeouts {lfm3['long'].timeouts}; yes/no {lfm3['yesno'].caught} {lfm3['yesno'].alarms}; caught vs Apple p {lfm3_caught:.4f}; 4-bit caught {lfm3_4bit['long'].caught}")
assert lfm3_caught < 0.05 and lfm3["long"].caught < apple["long"].caught, "LFM3 is no longer clearly behind Apple's model on Important notifications"
assert abs(lfm3["long"].alarms - apple["long"].alarms) / apple["long"].others < 0.03, "LFM3's false alarms are no longer about Apple's"
assert lfm3_4bit["long"].caught < lfm3["long"].caught and lfm3["yesno"].caught < lfm3["long"].caught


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


def link(href, text):
    return f'<a href="{href}" {label(text, text)}>{esc(text)}</a>'


def mixed(*parts):
    """A paragraph of text and links: (en, ja) pairs and ready-made links."""
    return "      <p>" + "".join(part if isinstance(part, str) else span(*part) for part in parts) + "</p>"


def section(*lines):
    return '    <section class="karui-section">\n' + "\n".join(lines) + "\n    </section>"


def li(en, ja):
    return el("li", en, ja)


def bullets(*items):
    return "      <ul>" + "".join(item if item.startswith("<li") else f"<li>{item}</li>" for item in items) + "</ul>"


PROMPTS = ("long", "yesno")


def chart(title_en, title_ja, part, whole, lower_wins=False, among=lambda label: True):
    """A bar per model, drawn for the long prompt and carrying the yes/no question's
    figures too, for the switch above the charts. Green only where the lead is clear."""
    winners = {}
    for prompt in PROMPTS:
        ranked = sorted(MODELS, key=lambda m: part(m[prompt]) / whole(m[prompt]), reverse=not lower_wins)
        winners[prompt] = ranked[0]["key"] if paired_p(ranked[0][prompt], ranked[1][prompt], among) < 0.05 else None
    out = f'      <figure class="karui-chart">{el("p", title_en, title_ja, "karui-chart-title")}<div class="karui-bars-pair">'
    for m in MODELS:
        figures = {prompt: (part(m[prompt]), whole(m[prompt])) for prompt in PROMPTS}
        fraction = {prompt: a / b for prompt, (a, b) in figures.items()}
        value = {prompt: pct(a, b) for prompt, (a, b) in figures.items()}
        count_en = {prompt: f" ({a} of {b})" for prompt, (a, b) in figures.items()}
        count_ja = {prompt: f"（{b}件中{a}件）" for prompt, (a, b) in figures.items()}
        won = " ".join(prompt for prompt in PROMPTS if winners[prompt] == m["key"])

        def both(en, ja):
            return " ".join(f'data-en-{prompt}="{esc(en[prompt])}" data-ja-{prompt}="{esc(ja[prompt])}"' for prompt in PROMPTS)

        out += (
            f'<span class="karui-bar-label">{el("span", m["name"], m["name_ja"], "karui-bar-label-full")}{el("span", m["short"], m["short"], "karui-bar-label-short")}</span>'
            f'<div class="karui-bar-row"><span class="karui-bar {"karui-winner" if "long" in won.split() else "karui-other"}" data-long="{fraction["long"]:.3f}" data-yesno="{fraction["yesno"]:.3f}" data-win="{won}" style="width: calc((100% - var(--karui-value-room)) * {fraction["long"]:.3f})"></span>'
            f'<span class="karui-bar-value"><span {label(value["long"], value["long"])} {both(value, value)}>{esc(value["long"])}</span>'
            f'<span class="karui-bar-count" {label(count_en["long"], count_ja["long"])} {both(count_en, count_ja)}>{esc(count_en["long"])}</span></span></div>'
        )
    return out + "</div></figure>"


def time_chart():
    """Median seconds an answer, for both prompts, on one scale so the bars shrink
    when the switch goes to the yes/no question. No winner is marked: the models run
    on different software, so each is only comparable with itself."""
    slowest = max(m[f"seconds_{prompt}"] for m in MODELS for prompt in PROMPTS)
    out = f'      <figure class="karui-chart">{el("p", "Median time per answer", "回答1件あたりの時間（中央値）", "karui-chart-title")}<div class="karui-bars-pair">'
    for m in MODELS:
        seconds = {prompt: m[f"seconds_{prompt}"] for prompt in PROMPTS}
        text_en = {prompt: f"{seconds[prompt]:.1f} s" for prompt in PROMPTS}
        text_ja = {prompt: f"{seconds[prompt]:.1f}秒" for prompt in PROMPTS}
        both = " ".join(f'data-en-{prompt}="{esc(text_en[prompt])}" data-ja-{prompt}="{esc(text_ja[prompt])}"' for prompt in PROMPTS)
        out += (
            f'<span class="karui-bar-label">{el("span", m["name"], m["name_ja"], "karui-bar-label-full")}{el("span", m["short"], m["short"], "karui-bar-label-short")}</span>'
            f'<div class="karui-bar-row"><span class="karui-bar karui-other" data-long="{seconds["long"] / slowest:.3f}" data-yesno="{seconds["yesno"] / slowest:.3f}" data-win="" style="width: calc((100% - var(--karui-value-room)) * {seconds["long"] / slowest:.3f})"></span>'
            f'<span class="karui-bar-value"><span {label(text_en["long"], text_ja["long"])} {both}>{esc(text_en["long"])}</span></span></div>'
        )
    return out + "</div></figure>"


def table(head, rows):
    out = '      <div class="karui-table-scroll"><table class="karui-table"><thead><tr>' + "".join(el("th", en, ja) for en, ja in head) + "</tr></thead><tbody>"
    for row in rows:
        out += "<tr>" + "".join(el("td", en, ja) for en, ja in row) + "</tr>"
    return out + "</tbody></table></div>"


same = lambda text: (text, text)


def ran_out_en(count):
    return "never ran out" if count == 0 else f"ran out {count} time{'' if count == 1 else 's'}"


def ran_out_ja(count):
    return "間に合わなかった答えはありません" if count == 0 else f"間に合わなかったのは{count}件"
share = lambda score: pct(score.caught, score.important)
alarms = lambda score: pct(score.alarms, score.others)
overall = lambda score: pct(score.right, score.n, 1)

# What Karui is, for someone who lands on the note: the line KN001 and KN002 open with.
KARUI_LINE = (
    '      <p><a href="karui.html" data-label-en="Karui" data-label-ja="Karui">Karui</a>'
    '<span data-label-en=" is a private iPhone notification filter built on iOS 27’s new notification trigger." data-label-ja="は、iOS 27の新しい通知トリガーを使った、プライベートなiPhone向けの通知フィルターです。"> is a private iPhone notification filter built on iOS 27’s new notification trigger.</span></p>'
)

lede = section(
    KARUI_LINE,
    p(f"I benchmarked Apple’s on-device Foundation Model versus three other comparable on-device models that a developer might bundle, Qwen 3.5 4B, Gemma 4 E2B and Bonsai 2 4B, on the same notifications and with the same prompts. With Karui’s long prompt Bonsai was more accurate overall, by {BONSAI_LEAD} points. With a single yes/no question Qwen was, by {QWEN_LEAD} points. Apple’s caught the most Important notifications either way.",
      f"AppleのオンデバイスFoundation Modelを、開発者がアプリに同梱しそうな同等のオンデバイスモデル3つ、Qwen 3.5 4B、Gemma 4 E2B、Bonsai 2 4Bと比べました。通知もプロンプトも同じです。Karuiの長いプロンプトでは、全体ではBonsaiのほうが{BONSAI_LEAD}ポイント正確でした。「はい／いいえ」の質問1つでは、Qwenのほうが{QWEN_LEAD}ポイント正確でした。重要な通知を最も多く拾えたのは、どちらの場合もAppleのモデルでした。"),
    mixed(("Why would anyone bundle a third-party model when Apple’s on-device one ships on all the latest devices running iOS 27? Because ",
           "iOS 27を搭載した最新のデバイスにはどれもAppleのオンデバイスモデルが入っているのに、なぜサードパーティのモデルを同梱するのでしょうか。それは、"),
          f'<a href="karui-technote-kn001.html" {label("iOS can refuse background requests to Apple’s model", "iOSがAppleのモデルへのバックグラウンドリクエストを拒否することがあり")}>iOS can refuse background requests to Apple’s model</a>',
          (", and a model an app brings itself isn’t rate limited.", "、アプリが自分で用意したモデルにはレート制限がかからないからです。")),
    p("830 notifications · Run on macOS 27.3 · " + ("Updated December 11, 2026" if THREE_RUNS else "November 30, 2026"),
      "830件の通知 · macOS 27.3で実行 · " + ("2026年12月11日更新" if THREE_RUNS else "2026年11月30日"), "karui-note-meta"),
    # Until Qwen and Gemma have their three runs, the note says it isn't final.
    *([] if THREE_RUNS else [p(
        f"Preliminary: {ONCE_NAME} {'have' if BOTH_ONCE else 'has'} only run the benchmark once so far. Two more runs {'of each ' if BOTH_ONCE else ''}are under way, and I’ll update the figures when they finish.",
        f"暫定版です。{ONCE_NAME_JA}は、まだベンチマークを1回しか実行していません。{'それぞれ' if BOTH_ONCE else ''}あと2回の実行が進行中で、終わり次第、数値を更新します。",
        "karui-quote")]),
)

l_apple, l_qwen, l_gemma, l_bonsai = apple["long"], qwen["long"], gemma["long"], bonsai["long"]
results = [
    "      " + el("h2", "Results", "結果"),
    mixed(("Each model categorized every notification twice: with Karui’s long on-device prompt, and with the single yes/no question from ",
           "どのモデルにも、すべての通知を2通りに分類させました。Karuiのオンデバイス用の長いプロンプトと、"),
          link("karui-technote-kn008.html", "KN008"),
          (". Notifications marked as important interrupt me, so that is what I measure. The charts start on the long prompt.",
           "の「はい／いいえ」の質問1つです。重要とされた通知は私の手を止めるので、そこを測ります。グラフは最初、長いプロンプトの結果を表示しています。")),
    '      <p class="karui-prompt-switch" role="group" aria-label="Prompt">' + span("Asked with ", "質問の方法：")
    + '<button type="button" data-prompt="long" aria-pressed="true" ' + label("long prompt", "長いプロンプト") + '>long prompt</button>'
    + '<span class="footer-separator" aria-hidden="true">|</span>'
    + '<button type="button" data-prompt="yesno" aria-pressed="false" ' + label("yes/no question", "はい／いいえの質問") + '>yes/no question</button></p>',
    '      <p class="karui-legend"><span><span class="karui-swatch karui-winner" aria-hidden="true"></span>' + span("Winner, where the lead is clear", "勝者（差がはっきりしている場合）") + "</span></p>",
    chart("Important notifications caught", "重要な通知を拾えた割合", lambda s: s.caught, lambda s: s.important, among=lambda label: label == "notifyNow"),
    chart("Notifications incorrectly marked Important", "誤って重要と判定された通知", lambda s: s.alarms, lambda s: s.others, lower_wins=True, among=lambda label: label != "notifyNow"),
    chart("Overall, Important or not", "全体（重要かどうか）", lambda s: s.right, lambda s: s.n),
    time_chart(),
    p("On an M5 Mac. Apple’s model runs through Apple’s own framework and the other three through Ollama, so the times show how each model changes between prompts more than how the models rank. Bonsai’s are from the answers it gave overnight; later ones shared the Mac with other work.",
      "M5のMacでの時間です。AppleのモデルはApple自身のフレームワークで、ほかの3つはOllamaで動いているため、この時間はモデル同士の順位よりも、プロンプトによる各モデルの変化を見るためのものです。Bonsaiの時間は、夜間に出した答えのものです。それ以降の答えは、Macでほかの作業が動いている中で出したものだからです。",
      "karui-table-note"),
    p(f"With the long prompt, Bonsai is the most accurate overall: {overall(l_bonsai)} against {overall(l_apple)} for Apple’s model (exact McNemar {p_text(bonsai_overall)}). Qwen and Gemma, both at {overall(l_qwen)}, sit between the two and aren’t clearly apart from either (p ≥ {min(between_ps):.2f}).",
      f"長いプロンプトでは、全体で最も正確なのはBonsaiです。Bonsaiが{overall(l_bonsai)}、Appleのモデルが{overall(l_apple)}でした（正確McNemar検定で{p_text(bonsai_overall)}）。QwenとGemmaはどちらも{overall(l_qwen)}でその間にあり、どちらとの差もはっきりしません（p ≥ {min(between_ps):.2f}）。"),
    mixed((f"They get there differently. Apple’s model caught {share(l_apple)} of my Important notifications and raised a false alarm on {alarms(l_apple)} of the rest. Gemma caught {share(l_gemma)} with {alarms(l_gemma)}, Bonsai {share(l_bonsai)} with {alarms(l_bonsai)}, and Qwen only {share(l_qwen)} with {alarms(l_qwen)}. Bonsai’s lead overall comes from raising about half as many false alarms as Apple’s model, not from catching more. For a filter, missing what matters is the worse mistake (",
           f"ただし、そこに至る道筋は違います。Appleのモデルは重要な通知の{share(l_apple)}を拾い、それ以外の{alarms(l_apple)}で誤報を出しました。Gemmaは{share(l_gemma)}を拾って誤報は{alarms(l_gemma)}、Bonsaiは{share(l_bonsai)}を拾って誤報は{alarms(l_bonsai)}、Qwenは{share(l_qwen)}しか拾えず誤報は{alarms(l_qwen)}でした。Bonsaiが全体で上回るのは、より多く拾えるからではなく、誤報がAppleのモデルのおよそ半分で済むからです。フィルターにとっては、大事なものを見逃すほうが悪い失敗です（"),
          link("karui-technote-kn006.html", "KN006"),
          (f"), so of the four I’d still pick Apple’s. Its lead on Important notifications over Gemma and Bonsai, the next two, is clear ({p_text(max(caught_gemma, caught_bonsai))} or less).",
           f"）。そのため、4つの中では今もAppleのモデルを選びます。重要な通知については、次に多く拾えたGemmaとBonsaiとの差ははっきりしています（{p_text(max(caught_gemma, caught_bonsai))}以下）。")),
    p(f"Apple’s also has the fewest parameters: {apple['parameters_en']} by Apple’s own description, against {qwen['parameters_en']} each for Qwen 3.5 4B and Bonsai 2 4B, and {gemma['parameters_en']} for Gemma 4 E2B, whose name counts the memory it needs, not its size. Bonsai is the smallest to ship, because each of its weights takes one of only three values: a {DOWNLOAD_GB['bonsai']} GB download, against {DOWNLOAD_GB['qwen']} GB for Qwen and {DOWNLOAD_GB['gemma']} GB for Gemma in the builds I ran.",
      f"Appleのモデルは、パラメータ数も最も少ないモデルです。Appleの説明では{apple['parameters_ja']}で、Qwen 3.5 4BとBonsai 2 4Bはどちらも{qwen['parameters_ja']}、Gemma 4 E2Bは{gemma['parameters_ja']}です。Gemmaの名前の「E2B」は、モデルの大きさではなく必要なメモリを表しています。同梱するなら最も小さいのはBonsaiです。重みの1つ1つが3通りの値しか取らないためで、今回使ったビルドのダウンロードサイズは、Bonsaiが{DOWNLOAD_GB['bonsai']} GB、Qwenが{DOWNLOAD_GB['qwen']} GB、Gemmaが{DOWNLOAD_GB['gemma']} GBでした。"),
    p(f"Qwen and Bonsai were slow enough to matter: medians of {qwen['seconds_long']:.1f} and {bonsai['seconds_long']:.1f} seconds an answer on an M5 Mac, and {l_qwen.timeouts} and {l_bonsai.timeouts} of each one’s {l_qwen.asked} answers ran out of Karui’s 20 seconds. Gemma took {gemma['seconds_long']:.1f} seconds and {ran_out_en(l_gemma.timeouts)}; Apple’s model took {apple['seconds_long']:.1f} and {ran_out_en(l_apple.timeouts)}.",
      f"QwenとBonsaiは、無視できないほど遅いモデルでした。M5のMacで回答1件あたりの中央値はQwenが{qwen['seconds_long']:.1f}秒、Bonsaiが{bonsai['seconds_long']:.1f}秒で、それぞれ{l_qwen.asked}件の回答のうち、Qwenは{l_qwen.timeouts}件、Bonsaiは{l_bonsai.timeouts}件がKaruiの20秒の制限に間に合いませんでした。Gemmaは{gemma['seconds_long']:.1f}秒で{ran_out_ja(l_gemma.timeouts)}。Appleのモデルは{apple['seconds_long']:.1f}秒で{ran_out_ja(l_apple.timeouts)}です。"),
]

transfer = [
    "      " + el("h2", "A prompt doesn’t carry over", "プロンプトはそのまま使い回せない"),
    mixed(("Karui’s prompts were written against Apple’s model. Swapping the long prompt for one yes/no question (", "KaruiのプロンプトはAppleのモデルに合わせて書いたものです。長いプロンプトを「はい／いいえ」の質問1つに置き換えると（"),
          link("karui-technote-kn008.html", "KN008"),
          (") moved no model’s overall accuracy by as much as 3 points, but it changed what each one caught.", "）、全体の正解率はどのモデルでも3ポイントも動きませんでしたが、拾える通知は変わりました。")),
    table(
        [("Model and prompt", "モデルとプロンプト"), ("Caught", "拾えた"), ("False alarms", "誤報"), ("Overall", "全体")],
        [row for m in MODELS for row in (
            [(f"{m['name']}, long prompt", f"{m['name_ja']}、長いプロンプト"), same(share(m["long"])), same(alarms(m["long"])), same(overall(m["long"]))],
            [(f"{m['name']}, yes/no", f"{m['name_ja']}、はい／いいえ"), same(share(m["yesno"])), same(alarms(m["yesno"])), same(overall(m["yesno"]))],
        )]),
    p(f"Apple’s model barely moved, Qwen caught more, Bonsai caught less, and Gemma missed most of what matters. With the yes/no question Qwen is the most accurate of the four overall, {overall(qwen['yesno'])} against {overall(apple['yesno'])} for Apple’s model ({p_text(yesno_overall_ps[('apple', 'qwen')])}), because it raises about half as many false alarms; its lead over Bonsai, at {overall(bonsai['yesno'])}, isn’t clear ({p_text(yesno_qwen_bonsai)}). It still misses {pct(qwen['yesno'].important - qwen['yesno'].caught, qwen['yesno'].important)} of my Important notifications, where Apple’s model misses {pct(apple['yesno'].important - apple['yesno'].caught, apple['yesno'].important)}. Each also got faster, Apple’s by about six times, Qwen’s by about four, Bonsai’s by about three and Gemma’s by under three. A model an app brings needs its own wording and its own test, not Karui’s prompt as it stands.",
      f"Appleのモデルはほとんど変わらず、Qwenはより多く拾うようになり、Bonsaiは拾える数が減り、Gemmaは大事な通知のほとんどを見逃すようになりました。はい／いいえの質問では、全体で最も正確なのはQwenです。Qwenが{overall(qwen['yesno'])}、Appleのモデルが{overall(apple['yesno'])}で（{p_text(yesno_overall_ps[('apple', 'qwen')])}）、誤報がおよそ半分で済むためです。{overall(bonsai['yesno'])}のBonsaiとの差は、はっきりしません（{p_text(yesno_qwen_bonsai)}）。それでもQwenは重要な通知の{pct(qwen['yesno'].important - qwen['yesno'].caught, qwen['yesno'].important)}を見逃し、Appleのモデルが見逃すのは{pct(apple['yesno'].important - apple['yesno'].caught, apple['yesno'].important)}です。速度はどれも上がり、Appleのモデルは約6倍、Qwenは約4倍、Bonsaiは約3倍、Gemmaは3倍弱でした。アプリが用意するモデルには、Karuiのプロンプトをそのまま使うのではなく、そのモデル用の文面と、そのモデルでのテストが必要です。"),
]

l_lfm3 = lfm3["long"]
smaller = [
    "      " + el("h2", "A smaller model catches fewer", "より小さなモデルは、拾える数がさらに少ない"),
    p(f"I also tried a model smaller than Apple’s: Liquid AI’s LFM3 1.7B, with {lfm3['parameters_en']} parameters, in its 8-bit build (a {LFM3_GB} GB download) on Ollama 0.40.19. With the long prompt it caught {share(l_lfm3)} of my Important notifications, against {share(l_apple)} for Apple’s model ({p_text(lfm3_caught)}), while raising about as many false alarms, {alarms(l_lfm3)} against {alarms(l_apple)}; overall it was {overall(l_lfm3)}. Its 4-bit build ({LFM3_4BIT_GB} GB) caught fewer still, {share(lfm3_4bit['long'])}. With the yes/no question it caught only {share(lfm3['yesno'])}. A smaller model didn’t do this job, even with the simpler question.",
      f"Appleのモデルより小さいモデルも試しました。Liquid AIのLFM3 1.7B（パラメータ数{lfm3['parameters_ja']}）の8ビット版で、ダウンロードサイズは{LFM3_GB} GB、Ollama 0.40.19で動かしています。長いプロンプトでは、重要な通知を拾えたのは{share(l_lfm3)}で、Appleのモデルの{share(l_apple)}に届きませんでした（{p_text(lfm3_caught)}）。誤報は{alarms(l_lfm3)}で、Appleのモデルの{alarms(l_apple)}とほぼ同じです。全体では{overall(l_lfm3)}でした。4ビット版（{LFM3_4BIT_GB} GB）は、拾えた割合がさらに低い{share(lfm3_4bit['long'])}でした。はい／いいえの質問では、拾えたのは{share(lfm3['yesno'])}だけです。このタスクには、より小さなモデルでは足りず、質問を単純にしても変わりませんでした。"),
]

runs_en = "Every model answered each notification three times, and the figures use the majority." if THREE_RUNS else ("Apple’s model answered each notification three times, and its figures use the majority. Qwen and Gemma answered once." if BOTH_ONCE else f"Apple’s model and {'Gemma' if ONCE_NAME == 'Qwen' else 'Qwen'} answered each notification three times, and their figures use the majority. {ONCE_NAME} answered once.")
runs_ja = "どのモデルも各通知に3回ずつ答え、数値にはその多数決を使っています。" if THREE_RUNS else ("Appleのモデルは各通知に3回ずつ答え、数値にはその多数決を使っています。QwenとGemmaは1回ずつです。" if BOTH_ONCE else f"Appleのモデルと{'Gemma' if ONCE_NAME == 'Qwen' else 'Qwen'}は各通知に3回ずつ答え、数値にはその多数決を使っています。{ONCE_NAME}は1回だけです。")

how = [
    "      " + el("h2", "How it works", "測定方法"),
    "      <ul>"
    + "<li>" + span("The notifications are the same 830 of my own as in ", "通知は、") + link("karui-technote-kn008.html", "KN008")
    + span(", graded by hand without seeing Karui’s answers; 221 of them are Important.", "と同じ、Karuiの答えを見ずに手作業で採点した自分の通知830件です。そのうち重要は221件です。") + "</li>"
    + li("Foundation Models lets an app plug in a model of its own, and Karui’s classifier runs on it unchanged: the same instructions, the same prompt, and the same structured answer. Qwen, Gemma and Bonsai ran that way on an M5 Mac through Ollama: Qwen and Gemma in 4-bit builds on Ollama 0.32.4, and Bonsai, Prism ML’s model with three-valued weights, on the newer Ollama 0.40.19.",
         "Foundation Modelsではアプリが独自のモデルを組み込めて、Karuiの分類器はそのまま動きます。指示も、プロンプトも、構造化された答えも同じです。Qwen、Gemma、Bonsaiは、この方法でM5のMac上のOllamaで動かしました。QwenとGemmaは4ビット版をOllama 0.32.4で、重みが3通りの値を取るPrism MLのモデルであるBonsaiは、より新しいOllama 0.40.19で動かしています。")
    + li(runs_en + " An answer that took longer than Karui’s 20 seconds counts as no answer, as it would in the app.",
         runs_ja + "Karuiの20秒の制限を超えた答えは、アプリと同じく、答えなしとして数えています。")
    + "</ul>",
    mixed(("Nothing in this test left my Mac. Karui itself uses only Apple’s on-device model and, with Apple Private Cloud on, Private Cloud Compute (",
           "このテストでは、何もMacの外に送っていません。Karui自体が使うのは、Appleのオンデバイスモデルと、Apple Private CloudがオンのときのPrivate Cloud Computeだけです（"),
          link("karui-technote-kn004.html", "KN004"), (").", "）。")),
]

caveats = [
    "      " + el("h2", "Caveats and next", "注意点と今後"),
    bullets(
        li("The prompts favor Apple’s model, since that’s the one they were written and adjusted against. With wording of their own, the other three might do better than this.",
           "プロンプトはAppleのモデルに有利です。そのモデルに合わせて書き、調整してきたものだからです。専用の文面を用意すれば、ほかの3つはこれより良い結果になるかもしれません。"),
        "<li>" + span("This ran on a Mac. On an iPhone, ", "これはMacでの結果です。iPhoneでは、")
        + f'<a href="https://developer.apple.com/documentation/metal/preparing-your-metal-app-to-run-in-the-background" {label("an app in the background can’t use the GPU", "バックグラウンドのアプリはGPUを使えません")}>an app in the background can’t use the GPU</a>'
        + span(", which is where models like these usually run. Karui sorts in the background, so a model it brought would have to run on the Neural Engine or the CPU there, and fit the memory an app gets. I haven’t tried either.",
               "。こうしたモデルは通常GPUで動きます。Karuiはバックグラウンドで仕分けを行うので、同梱したモデルはNeural EngineかCPUで動かし、アプリに与えられるメモリに収める必要があります。どちらもまだ試していません。") + "</li>",
        li("One grader, me, and of the 830 notifications only 221 are Important, so the share caught could be about 6 points off either way.",
           "採点者は私1人です。また、830件のうち重要な通知は221件だけなので、重要な通知を拾えた割合は前後6ポイントほどずれる可能性があります。"),
    ),
]

revisions = [
    "      " + el("h2", "Revision History", "改訂履歴"),
    "      <ul><li>" + el("span", "2026-12-11", "2026-12-11", "karui-revision-date")
    + span(" Added LFM3 1.7B, a model smaller than Apple’s, in place of the caveat that I hadn’t tried one. It caught fewer Important notifications than Apple’s model.",
           " Appleのモデルより小さいLFM3 1.7Bを追加し、小さいモデルはまだ試していないという注意点を置き換えました。重要な通知を拾えた数は、Appleのモデルより少ない結果でした。")
    + "</li><li>" + el("span", "2026-12-01", "2026-12-01", "karui-revision-date")
    + span(" Qwen and Gemma have now answered each notification three times; the first version had one run of each. With three runs, Qwen leads overall with the yes/no question, and the summary says so.",
           " QwenとGemmaが、各通知に3回ずつ答え終わりました。最初の版ではそれぞれ1回だけでした。3回の結果では、はい／いいえの質問でQwenが全体で最も正確になったため、冒頭の要約もそれに合わせました。")
    + "</li><li>" + el("span", "2026-12-01", "2026-12-01", "karui-revision-date")
    + span(" Added Bonsai 2 4B. With the long prompt it is more accurate overall than Apple’s model, which the earlier title said matched the open models, so the title and summary now say what held up: Apple’s model catches the most Important notifications.",
           " Bonsai 2 4Bを追加しました。長いプロンプトでは、全体でAppleのモデルより正確です。以前のタイトルは「Appleのモデルはオープンモデルに並ぶ」としていたため、タイトルと要約を、変わらず成り立つ結果に合わせました。重要な通知を最も多く拾えるのはAppleのモデルです。")
    + "</li></ul>",
]

# ---------------------------------------------------------------- page, from KN006's frame

frame = open(f"{SITE}/karui-technote-kn006.html", encoding="utf-8").read().split("\n")
first_section = next(i for i, line in enumerate(frame) if line.strip() == '<section class="karui-section">')
all_notes = next(i for i, line in enumerate(frame) if "← All Technical Notes" in line)
assert frame[all_notes - 1].strip() == '<section class="karui-section">'
head = "\n".join(frame[:first_section])
tail = "\n".join(frame[all_notes - 1:])
h1 = re.search(r'<h1 data-label-en="([^"]*)" data-label-ja="([^"]*)"', head)
description = re.search(r'<meta name="description" content="[^"]*" data-label-en="([^"]*)" data-label-ja="([^"]*)"', head)
for old, new in ((h1.group(1), esc(TITLE_EN)), (h1.group(2), esc(TITLE_JA)), (description.group(1), esc(DESC_EN)), (description.group(2), esc(DESC_JA))):
    assert old in head
    head = head.replace(old, new)
head = head.replace("technotes/kn006", "technotes/kn009").replace('content="2026-10-29"', 'content="2026-11-30"')
head = head.replace('data-label-en="KN006"', 'data-label-en="KN009"').replace('data-label-ja="KN006"', 'data-label-ja="KN009"').replace(">KN006</span>", ">KN009</span>")
assert "KN006" not in head and "kn006" not in head

SWITCH_STYLE = """    /* The prompt switch above the charts, as the changelog's view switch. */
    .karui-prompt-switch { margin: 8pt 0 2pt !important; color: #555; }
    .karui-prompt-switch button { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
    .karui-prompt-switch button[aria-pressed="true"] { color: #1a211e; font-weight: 600; text-decoration: none; cursor: default; }
    .karui-prompt-switch .footer-separator { margin: 0 6pt; color: #777; }
    .karui-bar { transition: width 0.35s ease, background-color 0.35s ease; }
    @media (prefers-reduced-motion: reduce) { .karui-bar { transition: none; } }
    /* The table's first column is long: on a narrow screen it wraps, so the table fits without scrolling. */
    @media (max-width: 560px) { .karui-table td:first-child, .karui-table th:first-child { white-space: normal; padding-right: 8pt; } }
  </style>"""
SWITCH_SCRIPT = """  <script>
    // Each bar carries both prompts' figures; the switch swaps them in place. The
    // labels are rewritten too, so switching language afterwards keeps the choice.
    document.querySelectorAll('[data-prompt]').forEach((button) => button.addEventListener('click', () => {
      const prompt = button.dataset.prompt;
      const key = prompt === 'long' ? 'Long' : 'Yesno';
      const japanese = document.documentElement.lang === 'ja';
      document.querySelectorAll('[data-prompt]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      document.querySelectorAll('.karui-bar[data-long]').forEach((bar) => {
        const wins = bar.dataset.win.split(' ').includes(prompt);
        bar.style.width = `calc((100% - var(--karui-value-room)) * ${bar.dataset[prompt]})`;
        bar.classList.toggle('karui-winner', wins);
        bar.classList.toggle('karui-other', !wins);
      });
      document.querySelectorAll('[data-en-long]').forEach((element) => {
        element.dataset.labelEn = element.dataset['en' + key];
        element.dataset.labelJa = element.dataset['ja' + key];
        element.textContent = japanese ? element.dataset.labelJa : element.dataset.labelEn;
      });
    }));
  </script>
</body>"""
assert head.count("  </style>") == 1 and tail.count("</body>") == 1
head = head.replace("  </style>", SWITCH_STYLE)
tail = tail.replace("</body>", SWITCH_SCRIPT)

page = "\n".join([head, lede, section(*results), section(*transfer), section(*smaller), section(*how), section(*caveats), *([section(*revisions)] if THREE_RUNS else []), tail])
open(f"{SITE}/karui-technote-kn009.html", "w", encoding="utf-8").write(page)
print("written", len(page), "bytes; three runs for all:", THREE_RUNS)

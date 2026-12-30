<!-- Texts for tests/test_parsers.py. "=====" and a name begin a new case. "expect:" lines at the start of a case are checked, too: a path in the result and its value. -->
===== headings of an exam that somebody wrote by hand
expect: title = "Midterm"
expect: points = 25
expect: questions.0.parts.0.id = "1a"
expect: questions.0.parts.1.label = "(b)"
expect: questions.1.title = "Energy"
expect: questions.1.parts.0.points = 10
expect: problems = []
# Midterm

## Question 1

Look at the cell.

### (a) (5 points)
What is it?
#### Solution
A cell.

### b) Why? [10 marks]
#### Solution
Because.

## 2. Energy (10 pts)
Explain energy.
**Answer:** The ability to do work.
**Solution:** Work and heat.
===== German words
expect: title = "Klausur"
expect: questions.0.n = "1"
expect: questions.0.points = 3.5
expect: questions.0.parts.0.answer = "Darum."
expect: questions.0.parts.0.hint = "Denk nach."
expect: questions.0.parts.0.text = "Warum?\n\n**Hinweis:** Rechnen Sie mit $g = 10$."
expect: questions.1.parts.0.points = 2
expect: problems = []
---
title: Klausur
language: de
---
## Aufgabe 1 (3,5 Punkte)
Warum?

**Hinweis:** Rechnen Sie mit $g = 10$.
#### Antwort
Darum.
#### Lösung
Weil.
#### Hinweis
Denk nach.

## Aufgabe 2: Zwei Teile

### 2.1 (2 Punkte)
Was?
#### Lösung: Das.
===== Chinese words
expect: questions.0.title = "细胞"
expect: questions.0.points = 10
expect: questions.1.points = 5
expect: questions.2.n = "3"
expect: problems = []
---
title: 期中考试
---
## 问题1：细胞（10分）
什么是细胞？
#### 答案
生命的基本单位。
#### 解析
所有生物都由细胞组成。
## 第2题 (5 分)
为什么？
#### 解答：因为。
## 题目 3（4分）
怎么样？
#### 解析
好。
===== options in every form
expect: questions.0.parts.0.kind = "choice"
expect: questions.0.parts.0.options.1.text = "![A triangle](figures/b.png)"
expect: questions.0.parts.1.options.2.key = "C"
expect: questions.0.parts.1.keys = ["A", "C"]
expect: questions.0.parts.2.options.0.text = "red"
expect: questions.0.parts.3.kind = "choice"
expect: questions.0.parts.3.options.0.text = "```svg \"a circle\"\n<svg viewBox=\"0 0 9 9\"><title>round</title></svg>\n```"
expect: questions.0.parts.4.kind = "open"
expect: questions.0.parts.5.kind = "open"
## Question 1
### 1.1 (1 point)
Which one is a triangle?

A.
![A circle](figures/a.png)
B.

![A triangle](figures/b.png)

#### Answer: B
#### Solution
Three sides.
### 1.2 (1 point)
Two are right.
- **A.** one
- **B.** two
- **C.** three
#### Answer: A, C
### 1.3 (1 point)
(A) red
(B) green
  and more
#### Answer: (B)
#### Solution
x
### 1.4 (1 point)
A.
```svg "a circle"
<svg viewBox="0 0 9 9"><title>round</title></svg>
```
B.
```svg
<svg viewBox="0 0 9 9"></svg>
```
#### Answer: A
#### Solution
x
### 1.5 (1 point)
A. one
B. two

Give your reason:
#### Solution
x
### 1.6 (1 point)
A. Einstein was born in Ulm. Where did he die?
#### Solution
Princeton.
===== mistakes that an author makes
expect: questions.0.points = 12
Some text without a title.

## Question 1 (12 points)
### 1.1
No points.
### 1.2 (4 points)
#### Answer: C
### 1.2 (0.3 points)
Twice.
A. x
B. y
#### Answer: C
### 2.1 (2 points)
Wrong place.
#### Solution: here
#### Solution: and again
### 2 (5 points)
Not a part.
#### Space: 8 lines, purple
#### Check: never
#### Paper:

## Question 3 (5 points)
a) First
b) Second
#### Erwartungshorizont
Alles.

## The end
===== answers that do not fit
## Question 1 (3 points)
A. a
B. b
#### Answer: the second one
## Question 2 (3 points)
A ____ and a ____ go.
#### Answer: cat; dog; cow
## Question 3 (3 points)
Costs $5 and not $7, but $x^2$ and $$y
#### Solution
![broken](figures/a.png 'x')
===== sections, code and tables
expect: questions.1.before = "# Part B\n\nChoose one of the two."
expect: questions.0.stem = ""
expect: questions.0.parts.0.space = 192
expect: questions.0.parts.0.paper = "grid"
expect: questions.1.parts.0.paper = "staff"
expect: problems = []
---
title: "Quoted: title"
minutes: 90
paper: lines
# a comment
---
# Quoted: title

Read this first.

# Question 1: Code (5 points)
```python
# Question 9 (1 point)
def f(): pass
```

| a | b |
|---|---|
| ## Question 7 | 2 |

#### Space: 8 lines, grid
#### Solution
~~~
## Question 8
~~~

# Part B

Choose one of the two.

# Question 2 (5 points)
Write a melody.
#### Paper: staff
#### Space: half a page
#### Solution
do re mi
===== numbers in a title are no question
expect: title = "Exam 2 (100 points)"
expect: questions.0.n = "1"
# Exam 2 (100 points)
## Part 2 (30 points)
## 1 (30 points)
What?
#### Solution
That.
===== all kinds of space
expect: questions.0.parts.0.space = 72
expect: questions.0.parts.1.space = 0
expect: questions.0.parts.2.space = 142
expect: questions.0.parts.3.space = 672
expect: questions.0.parts.4.space = 1344
expect: questions.0.parts.5.space = 28
expect: questions.0.parts.6.space = 120
expect: questions.0.parts.7.space = 2400
expect: questions.0.separate = false
# S
## Question 1
#### Check: together
### 1.1 (1 p)
x
#### Space: small
#### Solution
x
### 1.2 (1 p.)
x
#### Space: none
#### Solution
x
### 1.3 (1 Punkt)
x
#### Space: 5 cm, dotted
#### Solution
x
### 1.4 (1 mark)
x
#### Space: a full page
#### Solution
x
### 1.5 (1)
x
#### Space: 2 pages of lined paper
#### Solution
x
### 1.6 (1 pt)
x ____
#### Solution
x
### 1.7 (2 pts)
x
#### Solution
x
### 1.8 (1 pts)
x
#### Space: 900 lines
#### Solution
x
===== nothing in it
expect: title = "Practice exam"
===== a block that does not end
---
title: x
## Question 1 (1 point)
y
#### Solution
z
===== figures of every kind
## Question 1 (3 points)
![A cell \[after Hooke\]](figures/cell.png "a round cell"){width=60%} and ![](<figures/b.svg>) in a row.

```svg "The graph" {width=40%}
<svg viewBox="0 0 9 9"><title>rising</title><desc>a line from
the origin</desc></svg>
```

```svg Without quotes
<svg viewBox="0 0 9 9"></svg>
```

![bad one](figures/my file.png)

`![no figure](x.png)`
#### Solution
![page](figures/p.jpg){width=page}

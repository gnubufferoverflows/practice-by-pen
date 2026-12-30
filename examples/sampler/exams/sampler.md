---
title: One exam, many subjects
minutes: 40
paper: lines
---

# One exam, many subjects

Every question comes from another course, to show what is possible. Write your answers on this paper. You can also draw in the figures.

## Question 1: Biology

The figure shows a chloroplast.

![A chloroplast](figures/chloroplast.svg "A chloroplast, cut open. 1: a stack of thylakoids (granum). 2: the stroma, the fluid around the stacks. 3: the outer membrane."){width=62%}

### 1.1 (2 points)

Where do the light reactions take place?

A. In 1
B. In 2
C. In 3
D. Outside

#### Answer: A

#### Solution

1 is a stack of thylakoids. The pigments, the electron transport chain and the ATP synthase sit in the thylakoid membranes, so the light reactions happen there. 2 is the stroma, the place of the Calvin cycle. 3 is the outer membrane, which only encloses the chloroplast.

#### Hint

Where is the chlorophyll?

### 1.2 (5 points)

A plant comes from the light into a dark room. The Calvin cycle does not use light itself, but after a short time it stops, too. Explain why.

#### Space: 7 lines

#### Solution

The Calvin cycle needs ATP and NADPH to turn carbon dioxide into sugar. Both are made by the light reactions. In the dark no new ATP and NADPH are made. The stroma holds only a small store of them, and it is used up within seconds. Then 3-phosphoglycerate can no longer be reduced, and the cycle stops.

#### Marking

2 points: the cycle needs ATP and NADPH (1 point if only one of them is named). 2 points: both come from the light reactions, which stop in the dark. 1 point: the store is small and soon used up. It is also right to say that some enzymes of the cycle work only in the light.

#### Hint

What does the Calvin cycle get from the light reactions?

## Question 2: Economics

Frost destroys a large part of the coffee harvest.

### 2.1 (4 points)

Draw the change in the graph. Mark the old equilibrium with $E_1$ and the new one with $E_2$.

![The market for coffee](figures/market.svg "Axes: price P (upwards) and quantity Q (to the right). The demand curve D falls from the upper left to the lower right. The supply curve S1 rises from the lower left to the upper right. They cross in the middle."){width=66%}

#### Space: none

#### Answer

The supply curve shifts to the left, and the demand curve stays.

![The solution](figures/market-solution.svg "A second supply curve S2 lies to the left of S1, parallel to it. E1 is the crossing of D and S1. E2 is the crossing of D and S2, higher up and further left on the same demand curve."){width=60%}

#### Solution

With less coffee, less can be sold at every price. That is a shift of the whole supply curve to the left. The buyers want the same as before, so the demand curve does not move. The new equilibrium lies on the same demand curve, further up and further left.

#### Marking

2 points for the new supply curve to the left of the old one, 1 point for each equilibrium at the right place.

### 2.2 (4 points)

What happens to the price and to the quantity? A friend says: "The demand for coffee falls, because coffee is more expensive now." What is wrong with this sentence?

#### Space: 7 lines

#### Solution

The price rises, and the quantity falls. The demand does not fall: the demand curve stays where it is. Only the quantity demanded falls, because the higher price moves the buyers along the same curve. Demand itself changes only if something other than the price of coffee changes, for example income, taste or the price of tea.

#### Marking

1 point: the price rises. 1 point: the quantity falls. 2 points: a movement along the demand curve is not a shift of the curve.

#### Hint

Has the curve moved, or only the point on it?

## Question 3: Spanish

Write the verb in the right past tense.

### 3.1 (2 points)

Ayer mis padres ______________ (ir) al mercado y ______________ (comprar) fruta.

#### Answer: fueron; compraron

#### Solution

*Ayer* names a finished time, so both verbs are in the *pretérito*: *ir* is irregular (*fui, fuiste, fue, fuimos, fuisteis, fueron*), and *comprar* is regular.

### 3.2 (3 points)

Cuando yo ____________ (ser) niño, ____________ (vivir) en Lima. Un día ____________ (conocer) a mi mejor amigo.

#### Answer: era; vivía; conocí

#### Solution

*Era* and *vivía* describe how things were over a long time: *imperfecto*. *Un día* introduces one event that happened once: *pretérito*, so *conocí*.

#### Hint

Which verbs describe the background, and which one tells what happened?

## Question 4: History (8 points)

> We hold these truths to be self-evident: that all men and women are created equal; that they are endowed by their Creator with certain inalienable rights; that among these are life, liberty, and the pursuit of happiness.
>
> *Declaration of Sentiments, Seneca Falls, 1848*

Which older document do the authors use, and what do they change? Explain in a few sentences why they chose this form.

#### Space: 10 lines

#### Solution

The text copies the beginning of the Declaration of Independence from 1776. The authors add two words: "and women".

Almost everybody in the United States knew and respected the old text. With the same words the authors say that they ask for nothing new: the principles of their own country already demand equal rights for women. The small change also makes the contradiction visible, because the old text says "all men" and in practice left women out. In 1776 the sentence justified a break with an unjust government, so the form also suggests that laws made without the consent of women are unjust.

#### Marking

2 points for the Declaration of Independence, 2 points for the added words, 2 points for each of two reasons for the form.

## Question 5: Computer science

```python
def f(values):
    best = values[0]
    for v in values[1:]:
        if v > best:
            best = v
    return best
```

### 5.1 (3 points)

What does `f([3, 8, 5, 9])` return? Write down the value of `best` after each pass of the loop.

#### Space: 5 lines, grid

#### Answer: 9

#### Solution

`best` starts with 3.

| pass | `v` | `best` |
|:-:|:-:|:-:|
| 1 | 8 | 8 |
| 2 | 5 | 8 |
| 3 | 9 | 9 |

The function returns the largest value, 9.

### 5.2 (3 points)

For which list does the function fail, and why?

#### Space: 5 lines, grid

#### Solution

For the empty list. `values[0]` reads the first element, but an empty list has none, so Python stops with an `IndexError` before the loop begins.

#### Hint

Which line runs first, and what does it need?

## Question 6: Chemistry

Propane burns with oxygen.

### 6.1 (3 points)

Balance the equation: $\ce{C3H8 + O2 -> CO2 + H2O}$

#### Space: 4 lines, grid

#### Answer: $\ce{C3H8 + 5 O2 -> 3 CO2 + 4 H2O}$

#### Solution

Three C atoms on the left give $\ce{3 CO2}$. Eight H atoms give $\ce{4 H2O}$. Now there are $3\cdot 2+4=10$ O atoms on the right, so $\ce{5 O2}$ are needed on the left.

#### Hint

Begin with the carbon, and leave the oxygen for last.

### 6.2 (3 points)

How many grams of $\ce{CO2}$ come from 22 g of propane? Use 12 g/mol for C, 1 g/mol for H and 16 g/mol for O.

#### Space: 6 lines, grid

#### Answer: 66 g

#### Solution

One mole of propane weighs $3\cdot 12+8\cdot 1=44$ g, so 22 g are 0.5 mol. Each mole of propane gives 3 mol of $\ce{CO2}$, which makes 1.5 mol. One mole of $\ce{CO2}$ weighs $12+2\cdot 16=44$ g, and

$$1.5\ \text{mol}\cdot 44\ \text{g/mol}=66\ \text{g}.$$

#### Marking

1 point for the amount of propane, 1 point for the amount of carbon dioxide, 1 point for the mass.

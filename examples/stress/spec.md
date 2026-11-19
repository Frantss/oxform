# Stress test: joint mortgage application

A private workspace that builds one large, realistic form to find where Oxform breaks, is slow, or needs a
workaround. It is not a public example and has no row in the example catalogue. The expected behaviors are in
[behavior.feature](./behavior.feature). Each scenario has the tag of the rule it tests.

## Scope

- In: the form below, built with `@oxform/core` public entry points and rendered with `@oxform/react`. Behavior
  specs and type tests in this workspace. No timing or render-count specs.
- Later: the same form in `@oxform/solid` (Solid 1 and Solid 2), with the same behavior file.
- Out: a real lender API, real postcode data, styling beyond what a test needs, and a catalogue row.

## Fixed inputs of every scenario

- The application date is 2026-11-19. Ages and address history count from that date.
- Amounts are whole pounds (GBP).
- The postcode lookup and the save endpoint are test doubles. A scenario states their answer and delay.

## Values

```text
application
├─ loan          purpose (purchase | remortgage | equity-release), amount, termYears, existingLender?
├─ property      postcode, address, value, tenure
│                tenure = { type: freehold } | { type: leasehold, leaseYears, groundRent }
├─ applicants[1..2]
│  ├─ name, dateOfBirth, email, nationalInsurance
│  ├─ addresses[]       postcode, from (YYYY-MM), to (YYYY-MM | null for the current address)
│  ├─ employment[]      { type: employed, employer, startDate, income[] }
│  │                    | { type: self-employed, business, yearsTrading, netProfit: [year1, year2] }
│  │                    | { type: retired, pension, frequency }
│  │  └─ income[]       source (salary | bonus | overtime), amount, frequency (weekly | monthly | annual)
│  └─ outgoings[]       label, monthly
├─ liabilities[]  type (card | loan | other), owner (applicant-1 | applicant-2 | joint), balance, monthly,
│                 repaidBeforeCompletion
├─ deposit       sources[]  { type: savings, amount } | { type: gift, amount, giftor, relationship, giftLetter }
│                           | { type: sale, amount }
└─ declarations  one { accepted } per applicant
```

## Steps

The form shows one step at a time: 1 Loan and property, 2 Applicants, 3 Employment and income, 4 Commitments
(outgoings and liabilities), 5 Deposit, 6 Review and declarations. Step 5 shows only for the purpose `purchase`.

## Rules

Each rule has an id. "Error" is an entry of the blocking `error` check. "Warning" is an entry of the `warning` check,
which does not block a submit.

### Loan (L)

| Id  | Rule                                                                                                       | Message                                                           |
| --- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| L1  | The amount is from 25,000 to 2,000,000. Error outside the range                                            | `Enter an amount from £25,000 to £2,000,000`                      |
| L2  | The term is a whole number of years from 5 to 40. Error outside the range                                  | `Enter a term from 5 to 40 years`                                 |
| L3  | Each applicant is at most 75 at the end of the term. Error on the term                                     | `The term ends after applicant {n} turns 75`                      |
| L4  | Loan to value (amount ÷ property value) above 90% is a warning. Above 95% is an error on the amount        | `High loan to value ({ltv}%)` / `Loan to value cannot exceed 95%` |
| L5  | `remortgage` needs `existingLender`. Error when it is empty                                                | `Enter the current lender`                                        |
| L6  | `equity-release` needs every applicant to be 55 or older. Error on the purpose                             | `Every applicant must be 55 or older for equity release`          |
| L7  | Changing the purpose away from `purchase` removes the deposit step. The deposit values stay, not validated | None                                                              |

### Property (P)

| Id  | Rule                                                                                                                                        | Message                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| P1  | On blur of the postcode, a lookup runs and the postcode shows `Checking…`. An unknown postcode is an error. A known one fills `address`     | `We cannot find this postcode`                               |
| P2  | When the lookup fails (network), the postcode gets a warning and no error. A submit is allowed                                              | `We could not check this postcode`                           |
| P3  | Only the result of the last lookup applies. An older lookup that ends later changes nothing                                                 | None                                                         |
| P4  | Leasehold: lease years below 85 is a warning. Below 70 is an error                                                                          | `Short lease` / `The lease must have at least 70 years left` |
| P5  | Changing the tenure type replaces `tenure`. The fields of the old type and their messages leave the step, and the submit sends none of them | None                                                         |

### Applicants (A)

| Id  | Rule                                                                                                                                    | Message                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| A1  | One or two applicants. "Add applicant" shows only with one. Only applicant 2 can be removed                                             | None                                                   |
| A2  | Each applicant is 18 or older. Error on the date of birth                                                                               | `Applicants must be 18 or older`                       |
| A3  | An email is trimmed and lowercased as it is typed                                                                                       | None                                                   |
| A4  | The two emails differ. Error on the email of applicant 2                                                                                | `Each applicant needs their own email`                 |
| A5  | National Insurance: sent as `AB123456C` (uppercase, no spaces), shown as `AB 12 34 56 C`. Error on blur when the pattern does not match | `Enter a National Insurance number like AB 12 34 56 C` |
| A6  | Addresses: exactly one has no `to` (the current one). Error on the list otherwise                                                       | `Mark one address as the current address`              |
| A7  | Addresses cover every month from 2023-11 to 2026-11 with no gap. Error on the list, naming the first missing month                      | `Add where you lived in {YYYY-MM}`                     |
| A8  | Removing applicant 2 removes their block, their messages and their declaration                                                          | None                                                   |

### Employment and income (E)

| Id  | Rule                                                                                                                                                    | Message                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| E1  | Each applicant has at least one employment. Error on the list                                                                                           | `Add at least one employment`     |
| E2  | Changing the employment type replaces the item, as P5                                                                                                   | None                              |
| E3  | Self-employed needs 2 or more years trading. Error on `yearsTrading`                                                                                    | `Lenders need 2 years of trading` |
| E4  | Each income amount is above 0. Error on the amount                                                                                                      | `Enter an amount above £0`        |
| E5  | Annual income: weekly × 52, monthly × 12. Salary and pension count in full, bonus and overtime at 50%, self-employed as the mean of the two net profits | None                              |
| E6  | The review step shows the annual income of each applicant and the total, and they follow every change                                                   | None                              |

### Commitments (C)

| Id  | Rule                                                                                                                                                           | Message                                    |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| C1  | Balance and monthly payment are 0 or more. Error on the field                                                                                                  | `Enter £0 or more`                         |
| C2  | Owner `applicant-2` needs two applicants. Error on the owner, also after applicant 2 is removed. The owner choices list `applicant-2` only with two applicants | `This applicant is not on the application` |
| C3  | Liabilities with `repaidBeforeCompletion` do not count in affordability                                                                                        | None                                       |

### Affordability (F)

| Id  | Rule                                                                                                                                                                                              | Message                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| F1  | Multiple = amount ÷ (total annual income − 12 × the monthly payments of counted liabilities and outgoings). Above 4.5 is a warning on the amount. The message shows the multiple with one decimal | `This is {multiple}× your income`           |
| F2  | Above 5.5 is an error on the amount                                                                                                                                                               | `We cannot lend more than 5.5× your income` |

### Deposit (D)

| Id  | Rule                                                                                                 | Message                                                                      |
| --- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| D1  | For `purchase`, the sources add up to property value − amount. Error on the list with the difference | `Your deposit is £{difference} short` / `Your deposit is £{difference} over` |
| D2  | A gift needs the giftor, the relationship, and `giftLetter` accepted. Error on each missing field    | `Required`                                                                   |

### Steps and submit (S)

| Id  | Rule                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | "Next" validates the paths of the current step only, and waits for a pending run. With an error it stays and focuses the first field with an error. Warnings do not stop it |
| S2  | "Back" never validates and keeps every value                                                                                                                                |
| S3  | Submit (step 6) validates every path. With an error it opens the first step with an error and focuses its first field with an error                                         |
| S4  | Every applicant accepts the declaration. Error on each declaration that is not accepted                                                                                     |
| S5  | A second submit while one runs starts nothing new                                                                                                                           |
| S6  | A change of the values during the submit aborts it. Nothing is sent                                                                                                         |
| S7  | When the server refuses the application with issues by path, each issue shows on its field as an error, and the form opens the first step with one                          |
| S8  | No error and no warning shows on a field before it is blurred, or before a "Next" or a submit validates it                                                                  |

### Drafts (R)

| Id  | Rule                                                                                                                                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | 2 seconds after the last change, the values are saved as a draft. The status reads "Saving", then "Saved"                                                       |
| R2  | When the save fails, the status reads "Not saved". The next change tries again                                                                                  |
| R3  | "Unsaved changes" shows while the values differ from the last saved draft (deep equal), not while the form is dirty                                             |
| R4  | "Discard changes" restores the last saved draft, not the empty form, and clears every message                                                                   |
| R5  | Opening a saved draft renders its values on the server. After hydration the values and the step are the same, the fields validate, and no hydration error shows |

### Scale (X)

| Id  | Rule                                                                                     |
| --- | ---------------------------------------------------------------------------------------- |
| X1  | The form works with 500 liabilities                                                      |
| X2  | Removing or moving a liability keeps each other row's values and messages, and the focus |

### Types (T)

| Id  | Rule                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | `Path` of the values includes `applicants.${number}.employment.${number}.income.${number}.amount`. A path that does not exist is a type error |
| T2  | No handle state, slot state or check entry of the form is `any`                                                                               |

## What to record

Each place where the form needs a workaround, a cast or a limit goes in `reports/stress-mortgage.md`, with the path
and line, and whether `apps/docs/content/docs/limits.mdx` lists it. Rules A3, P5, E2 and R4 touch known limits
(parent writes in `normalizeEmail`, the reset baseline), so the workaround is part of the expected result.

## Open questions

- Above the error limit of L4 or F2, does the warning of the same rule also show? The scenarios assert the error
  only.
- F1 compares the exact multiple and shows it with one decimal, so 4.52 reads "This is 4.5× your income". Show
  two decimals, or round up?
- The 2 second save delay (R1) and the 55 age limit (L6) are taken from common practice, not from a lender.

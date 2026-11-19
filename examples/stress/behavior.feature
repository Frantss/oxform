# Source: ./spec.md. Each tag names the rule id of the spec that the scenario tests.
# Every scenario runs on the application date 2026-11-19, with test doubles for the postcode lookup and the save.

Feature: Joint mortgage application

  Rule: L1 - The amount is from 25,000 to 2,000,000

    @L1
    Scenario Outline: The amount is checked on blur
      Given the loan step is open
      When the applicant types "<amount>" in "Loan amount" and leaves the field
      Then "Loan amount" shows <result>

      Examples:
        | amount  | result                                                  |
        | 24999   | the error "Enter an amount from £25,000 to £2,000,000" |
        | 25000   | no error                                                |
        | 2000000 | no error                                                |
        | 2000001 | the error "Enter an amount from £25,000 to £2,000,000" |

  Rule: L2 - The term is a whole number of years from 5 to 40

    @L2
    Scenario Outline: The term is checked on blur
      Given the loan step is open
      When the applicant types "<term>" in "Term (years)" and leaves the field
      Then "Term (years)" shows <result>

      Examples:
        | term | result                                       |
        | 4    | the error "Enter a term from 5 to 40 years" |
        | 5    | no error                                     |
        | 40   | no error                                     |
        | 41   | the error "Enter a term from 5 to 40 years" |
        | 12.5 | the error "Enter a term from 5 to 40 years" |

  Rule: L3 - Each applicant is at most 75 at the end of the term

    @L3
    Scenario Outline: The term follows the age of the oldest applicant
      Given applicant 1 was born on 1990-05-01
      And applicant 2 was born on 1960-01-01
      When the term is <term> years and the form validates the term
      Then "Term (years)" shows <result>

      Examples:
        | term | result                                                |
        | 9    | no error                                              |
        | 10   | the error "The term ends after applicant 2 turns 75" |

    @L3 @A8
    Scenario: Removing the older applicant clears the term error
      Given applicant 2 was born on 1960-01-01
      And the term is 10 years
      And "Term (years)" shows the error "The term ends after applicant 2 turns 75"
      When the applicant removes applicant 2
      And the form validates the term
      Then "Term (years)" shows no error

  Rule: L4 - Loan to value above 90% is a warning, above 95% is an error

    @L4
    Scenario Outline: Loan to value on a property worth 200,000
      Given the property value is 200000
      When the loan amount is <amount> and the form validates the amount
      Then "Loan amount" shows <result>

      Examples:
        | amount | result                                             |
        | 180000 | no error and no warning                            |
        | 182000 | the warning "High loan to value (91%)"             |
        | 190000 | the warning "High loan to value (95%)"             |
        | 192000 | the error "Loan to value cannot exceed 95%"        |

    @L4 @S3
    Scenario: A loan-to-value warning does not block the submit
      Given every rule of the application holds
      And the loan amount gives a loan to value of 91%
      When the applicant submits the application
      Then the application is sent
      And "Loan amount" shows the warning "High loan to value (91%)"

    @L4
    Scenario: A change of the property value updates the warning on the amount
      Given the loan amount is 182000
      And the property value is 200000
      And "Loan amount" shows the warning "High loan to value (91%)"
      When the applicant changes the property value to 250000 and leaves the field
      Then "Loan amount" shows no warning

  Rule: L5 - A remortgage needs the current lender

    @L5
    Scenario: The current lender is required for a remortgage
      Given the purpose is "remortgage"
      When the applicant leaves "Current lender" empty and selects "Next"
      Then "Current lender" shows the error "Enter the current lender"
      And the loan step stays open

    @L5
    Scenario: The current lender is not asked for a purchase
      When the purpose is "purchase"
      Then the loan step shows no "Current lender" field

  Rule: L6 - Equity release needs every applicant to be 55 or older

    @L6
    Scenario Outline: The age limit of equity release
      Given the purpose is "equity-release"
      And applicant 1 was born on <birth date>
      When the form validates the purpose
      Then "Purpose" shows <result>

      Examples:
        | birth date | result                                                              |
        | 1971-11-19 | no error                                                            |
        | 1971-11-20 | the error "Every applicant must be 55 or older for equity release" |

  Rule: L7 - Only a purchase has a deposit step

    @L7
    Scenario: Leaving purchase removes the deposit step and keeps its values
      Given the purpose is "purchase"
      And the deposit has a savings source of 50000
      When the applicant changes the purpose to "remortgage"
      Then the step list does not show "Deposit"
      And a submit does not validate the deposit
      When the applicant changes the purpose back to "purchase"
      Then the deposit has a savings source of 50000

  Rule: P1 - The postcode lookup fills the address

    @P1
    Scenario: A known postcode fills the address
      Given the lookup knows "SW1A 1AA" as "10 Example Street, London"
      When the applicant types "SW1A 1AA" in "Postcode" and leaves the field
      Then "Postcode" shows "Checking…" while the lookup runs
      And "Address" holds "10 Example Street, London"
      And "Postcode" shows no error

    @P1
    Scenario: An unknown postcode is an error
      Given the lookup does not know "ZZ9 9ZZ"
      When the applicant types "ZZ9 9ZZ" in "Postcode" and leaves the field
      Then "Postcode" shows the error "We cannot find this postcode"
      And "Address" stays empty

  Rule: P2 - A failed lookup is a warning

    @P2
    Scenario: The lookup fails
      Given the lookup fails with a network error
      When the applicant types "SW1A 1AA" in "Postcode" and leaves the field
      Then "Postcode" shows the warning "We could not check this postcode"
      And "Postcode" shows no error
      And no unhandled promise rejection happens

    @P2 @S3
    Scenario: A failed lookup does not block the submit
      Given every rule of the application holds
      And the postcode has the warning "We could not check this postcode"
      When the applicant submits the application
      Then the application is sent

  Rule: P3 - Only the last lookup applies

    @P3
    Scenario: An older lookup that ends later changes nothing
      Given the lookup of "AA1 1AA" takes 500 ms and returns "1 Old Road"
      And the lookup of "BB2 2BB" takes 50 ms and returns "2 New Road"
      When the applicant types "AA1 1AA" in "Postcode" and leaves the field
      And the applicant types "BB2 2BB" in "Postcode" and leaves the field within 100 ms
      And the older lookup ends
      Then "Address" holds "2 New Road"
      And "Postcode" shows no error

  Rule: P4 - A short lease is a warning, a very short lease is an error

    @P4
    Scenario Outline: The lease length
      Given the tenure is "leasehold"
      When the applicant types "<years>" in "Lease years left" and leaves the field
      Then "Lease years left" shows <result>

      Examples:
        | years | result                                                  |
        | 85    | no error and no warning                                 |
        | 84    | the warning "Short lease"                               |
        | 70    | the warning "Short lease"                               |
        | 69    | the error "The lease must have at least 70 years left" |

  Rule: P5 - Changing the tenure type replaces the tenure

    @P5
    Scenario: Leasehold fields and their messages leave the step
      Given the tenure is "leasehold"
      And "Lease years left" shows the error "The lease must have at least 70 years left"
      When the applicant changes the tenure to "freehold"
      Then "Lease years left" does not show
      And the step shows no message

    @P5
    Scenario: A freehold sends no lease
      Given the tenure is "leasehold" with 60 lease years
      When the applicant changes the tenure to "freehold" and submits the application
      Then the application is sent with the tenure "freehold" and no lease fields

    @P5
    Scenario: Going back to leasehold starts empty
      Given "Lease years left" showed an error, and the tenure was changed to "freehold"
      When the applicant changes the tenure to "leasehold"
      Then "Lease years left" is empty
      And the step shows no message

  Rule: A1 - One or two applicants

    @A1
    Scenario: The second applicant can be added once
      Given the application has one applicant
      When the applicant selects "Add applicant"
      Then the application has two applicants
      And "Add applicant" is not shown

    @A1
    Scenario: Only applicant 2 can be removed
      Given the application has two applicants
      Then applicant 2 shows "Remove applicant"
      And applicant 1 shows no "Remove applicant"

  Rule: A2 - Each applicant is 18 or older

    @A2
    Scenario Outline: The minimum age
      Given the applicants step is open
      When the applicant types "<birth date>" in "Date of birth" of applicant 1 and leaves the field
      Then "Date of birth" of applicant 1 shows <result>

      Examples:
        | birth date | result                                       |
        | 2008-11-19 | no error                                     |
        | 2008-11-20 | the error "Applicants must be 18 or older"  |

  Rule: A3 - An email is trimmed and lowercased as it is typed

    @A3
    Scenario: Typing an email
      When the applicant types "  Ada.Lovelace@Example.COM " in "Email" of applicant 1
      Then "Email" of applicant 1 shows "ada.lovelace@example.com"

  Rule: A4 - The two emails differ

    @A4 @A3
    Scenario: Equal emails after normalizing
      Given applicant 1 has the email "ada@example.com"
      When the applicant types "ADA@example.com " in "Email" of applicant 2 and leaves the field
      Then "Email" of applicant 2 shows the error "Each applicant needs their own email"
      And "Email" of applicant 1 shows no error

    @A4
    Scenario: Changing applicant 1 clears the error on applicant 2
      Given both applicants have the email "ada@example.com"
      And "Email" of applicant 2 shows the error "Each applicant needs their own email"
      When the applicant changes "Email" of applicant 1 to "grace@example.com" and leaves the field
      Then "Email" of applicant 2 shows no error

  Rule: A5 - The National Insurance number is sent plain and shown grouped

    @A5
    Scenario Outline: The National Insurance number
      When the applicant types "<typed>" in "National Insurance number" of applicant 1 and leaves the field
      Then the field shows "<shown>"
      And the field shows <result>

      Examples:
        | typed         | shown         | result                                                            |
        | ab123456c     | AB 12 34 56 C | no error                                                          |
        | AB 12 34 56 C | AB 12 34 56 C | no error                                                          |
        | AB12345       | AB 12 34 5    | the error "Enter a National Insurance number like AB 12 34 56 C" |

    @A5
    Scenario: The number is sent with no spaces
      When the applicant types "ab 12 34 56 c" in "National Insurance number" of applicant 1 and submits the application
      Then the application is sent with the National Insurance number "AB123456C"

  Rule: A6 - Exactly one current address

    @A6
    Scenario Outline: The current address
      Given applicant 1 has <count> addresses with no end month
      When the form validates the addresses of applicant 1
      Then the address list of applicant 1 shows <result>

      Examples:
        | count | result                                                 |
        | 0     | the error "Mark one address as the current address"   |
        | 1     | no error about the current address                     |
        | 2     | the error "Mark one address as the current address"   |

  Rule: A7 - Three years of address history with no gap

    @A7
    Scenario Outline: The address history
      Given applicant 1 has the addresses <addresses>
      When the form validates the addresses of applicant 1
      Then the address list of applicant 1 shows <result>

      Examples:
        | addresses                                   | result                                        |
        | 2023-11 to now                              | no error                                      |
        | 2024-01 to now                              | the error "Add where you lived in 2023-11"   |
        | 2022-01 to 2025-01, 2025-03 to now          | the error "Add where you lived in 2025-02"   |
        | 2022-01 to 2025-03, 2025-02 to now          | no error                                      |

    @A7
    Scenario: Moving an address keeps the result
      Given applicant 1 has the addresses "2025-03 to now" and "2022-01 to 2025-02"
      When the applicant moves the second address to the top
      Then the address list of applicant 1 shows no error

  Rule: A8 - Removing applicant 2 removes everything of applicant 2

    @A8
    Scenario: Remove applicant 2
      Given "Email" of applicant 2 shows an error
      When the applicant removes applicant 2
      Then the block of applicant 2 does not show
      And the step shows no message
      And the review step shows the declaration of applicant 1 only

    @A8
    Scenario: Adding applicant 2 again starts empty
      Given applicant 2 was removed after the applicant typed "Grace" as their name
      When the applicant selects "Add applicant"
      Then "Name" of applicant 2 is empty
      And "Name" of applicant 2 shows no message

  Rule: E1 - At least one employment per applicant

    @E1
    Scenario: No employment
      Given applicant 1 has no employment
      When the applicant selects "Next" on the employment step
      Then the employment list of applicant 1 shows the error "Add at least one employment"
      And the employment step stays open

  Rule: E2 - Changing the employment type replaces the item

    @E2
    Scenario: From employed to self-employed
      Given employment 1 of applicant 1 is "employed" with one salary
      And its salary amount shows the error "Enter an amount above £0"
      When the applicant changes the employment type to "self-employed"
      Then "Employer" and the incomes of employment 1 do not show
      And "Business name" of employment 1 is empty
      And the step shows no message

    @E2
    Scenario: Changing the type of one employment keeps the others
      Given applicant 1 has two employments, and employment 2 has the employer "Navy"
      And employment 2 shows the error "Enter an amount above £0" on its salary
      When the applicant changes the type of employment 1 to "retired"
      Then employment 2 still shows the employer "Navy", its amount and its error

  Rule: E3 - Self-employed needs two years of trading

    @E3
    Scenario Outline: Years of trading
      Given employment 1 of applicant 1 is "self-employed"
      When the applicant types "<years>" in "Years trading" and leaves the field
      Then "Years trading" shows <result>

      Examples:
        | years | result                                       |
        | 1     | the error "Lenders need 2 years of trading" |
        | 2     | no error                                     |

  Rule: E4 - Each income amount is above 0

    @E4
    Scenario Outline: Income amount
      Given employment 1 of applicant 1 is "employed"
      When the applicant types "<amount>" in the amount of income 1 and leaves the field
      Then the amount of income 1 shows <result>

      Examples:
        | amount | result                                |
        | 0      | the error "Enter an amount above £0" |
        | 1      | no error                              |

    @E4
    Scenario: An error follows its income when it moves
      Given employment 1 of applicant 1 has the incomes "salary" and "bonus"
      And the amount of income 1 shows the error "Enter an amount above £0"
      When the applicant selects "Move up" on income 2
      Then income 1 is the bonus and shows no error
      And income 2 is the salary and shows the error "Enter an amount above £0"

  Rule: E5 - Annual income

    @E5
    Scenario Outline: Annual income of one applicant
      Given applicant 1 has only <incomes>
      Then the review step shows the annual income of applicant 1 as "<annual>"

      Examples:
        | incomes                                         | annual  |
        | a salary of 1000 weekly                         | £52,000 |
        | a salary of 4000 monthly                        | £48,000 |
        | a salary of 1000 weekly and a bonus of 10000 annual | £57,000 |
        | overtime of 500 monthly                         | £3,000  |
        | self-employed net profits of 40000 and 50000    | £45,000 |
        | a pension of 2000 monthly                       | £24,000 |

  Rule: E6 - The income totals follow every change

    @E6
    Scenario: The total follows a change in a nested income
      Given applicant 1 has only a salary of 52000 annual
      And applicant 2 has only a salary of 30000 annual
      And the review step shows the total "£82,000"
      When the salary of applicant 2 changes to 40000 annual
      Then the review step shows the total "£92,000"

    @E6 @A8
    Scenario: The total follows the removal of applicant 2
      Given the review step shows the total "£82,000" with £30,000 from applicant 2
      When the applicant removes applicant 2
      Then the review step shows the total "£52,000"

  Rule: C1 - Balances and payments are 0 or more

    @C1
    Scenario Outline: Liability amounts
      When the applicant types "<amount>" in "<field>" of liability 1 and leaves the field
      Then "<field>" of liability 1 shows <result>

      Examples:
        | field           | amount | result                        |
        | Balance         | -1     | the error "Enter £0 or more" |
        | Balance         | 0      | no error                      |
        | Monthly payment | -1     | the error "Enter £0 or more" |
        | Monthly payment | 0      | no error                      |

  Rule: C2 - A liability of applicant 2 needs applicant 2

    @C2 @A8
    Scenario: Removing applicant 2 flags their liabilities
      Given the application has two applicants
      And liability 3 has the owner "applicant-2"
      When the applicant removes applicant 2
      And the form validates the liabilities
      Then "Owner" of liability 3 shows the error "This applicant is not on the application"

    @C2
    Scenario: The owner list follows the applicants
      Given the application has one applicant
      Then the "Owner" choices of a liability are "applicant-1" and "joint"

  Rule: C3 - Liabilities repaid before completion do not count

    @C3 @F1
    Scenario: A repaid liability leaves the multiple
      Given the total annual income is 50000
      And liability 1 has a monthly payment of 500
      And the loan amount is 230000
      And "Loan amount" shows the warning "This is 5.2× your income"
      When the applicant marks liability 1 as repaid before completion
      And the applicant leaves "Loan amount" again
      Then "Loan amount" shows the warning "This is 4.6× your income"

  Rule: F1 - A multiple above 4.5 is a warning

    @F1
    Scenario Outline: The income multiple with an income of 50,000 and no commitments
      Given the total annual income is 50000
      And the property value is 1000000
      When the loan amount is <amount> and the form validates the amount
      Then "Loan amount" shows <result>

      Examples:
        | amount | result                                    |
        | 225000 | no warning about the income              |
        | 226000 | the warning "This is 4.5× your income"   |
        | 230000 | the warning "This is 4.6× your income"   |
        | 275000 | the warning "This is 5.5× your income"   |

  Rule: F2 - A multiple above 5.5 is an error

    @F2
    Scenario: The income multiple above 5.5
      Given the total annual income is 50000
      And the property value is 1000000
      When the loan amount is 280000 and the form validates the amount
      Then "Loan amount" shows the error "We cannot lend more than 5.5× your income"

    @F2 @S3
    Scenario: The income error blocks the submit
      Given every other rule of the application holds
      And the loan amount is 5.6 times the income
      When the applicant submits the application
      Then the application is not sent
      And the loan step is open with the focus on "Loan amount"

  Rule: D1 - The deposit adds up

    @D1
    Scenario Outline: Deposit total for a property of 300,000 and a loan of 240,000
      Given the purpose is "purchase"
      And the deposit sources add up to <total>
      When the applicant selects "Next" on the deposit step
      Then the deposit list shows <result>

      Examples:
        | total | result                                     |
        | 50000 | the error "Your deposit is £10,000 short" |
        | 60000 | no error                                   |
        | 70000 | the error "Your deposit is £10,000 over"  |

    @D1
    Scenario: A change of the loan amount updates the deposit error
      Given the deposit sources add up to 60000
      And the deposit list shows no error
      When the applicant changes the loan amount to 230000 on the loan step
      And the applicant selects "Next" on the deposit step
      Then the deposit list shows the error "Your deposit is £10,000 short"

  Rule: D2 - A gift needs the giftor, the relationship and the gift letter

    @D2
    Scenario: An incomplete gift
      Given the deposit has a gift of 60000 with no giftor, no relationship and no gift letter
      When the applicant selects "Next" on the deposit step
      Then "Giftor", "Relationship" and "Gift letter" of that source each show the error "Required"

    @D2 @E2
    Scenario: Changing a gift to savings drops the gift fields
      Given the deposit has a gift with the giftor "Ada"
      When the applicant changes the source type to "savings"
      Then the source holds no giftor, no relationship and no gift letter

  Rule: S1 - Next validates the current step only

    @S1
    Scenario: An error on the current step stops Next
      Given the loan step is open with an empty "Loan amount"
      And the applicants step has errors
      When the applicant selects "Next"
      Then the loan step stays open
      And the focus is on "Loan amount"
      And no field of the applicants step shows an error

    @S1
    Scenario: A warning does not stop Next
      Given the loan step has only the warning "High loan to value (91%)"
      When the applicant selects "Next"
      Then the applicants step is open

    @S1
    Scenario: Next waits for a pending lookup
      Given the lookup of the postcode takes 300 ms and does not know it
      When the applicant types the postcode and selects "Next" at once
      Then the loan step stays open after the lookup ends
      And "Postcode" shows the error "We cannot find this postcode"

  Rule: S2 - Back never validates

    @S2
    Scenario: Back from a step with errors
      Given the applicants step is open with an empty "Name" of applicant 1
      When the applicant selects "Back"
      Then the loan step is open
      And no new error shows on any step
      When the applicant selects "Next"
      Then "Name" of applicant 1 is still empty

  Rule: S3 - Submit validates every path

    @S3
    Scenario: Submit opens the first step with an error
      Given the review step is open
      And the applicants step and the deposit step have errors
      When the applicant submits the application
      Then the application is not sent
      And the applicants step is open with the focus on its first field with an error

    @S3
    Scenario: A valid application is sent once with the validated values
      Given every rule of the application holds
      When the applicant submits the application
      Then the application is sent once
      And the sent values equal the values of the form
      And the form shows that the application was sent

  Rule: S4 - Every applicant accepts the declaration

    @S4
    Scenario: Applicant 2 has not accepted
      Given the application has two applicants
      And only applicant 1 accepted the declaration
      When the applicant submits the application
      Then the declaration of applicant 2 shows the error "Required"
      And the application is not sent

  Rule: S5 - A second submit starts nothing new

    @S5
    Scenario: Double click on submit
      Given every rule of the application holds
      And the server takes 1 second to answer
      When the applicant selects "Submit" twice within 100 ms
      Then the application is sent once
      And "Submit" is disabled until the server answers

  Rule: S6 - A change during the submit aborts it

    @S6
    Scenario: A change during the submit validation
      Given every rule of the application holds
      And the postcode lookup of the submit validation takes 2 seconds
      When the applicant submits the application
      And the applicant changes the declaration of applicant 1 before the lookup ends
      Then the application is not sent
      When the applicant submits the application again
      Then the application is sent once

  Rule: S7 - Server issues show on their fields

    @S7
    Scenario: The server refuses with issues by path
      Given every rule of the application holds
      And the server refuses with the issue "Employer not verified" at "applicants.1.employment.0.employer"
      When the applicant submits the application
      Then the employment step is open
      And "Employer" of employment 1 of applicant 2 shows the error "Employer not verified"
      And the focus is on that field

    @S7
    Scenario: A server issue clears when the field changes
      Given "Employer" of employment 1 of applicant 2 shows the server error "Employer not verified"
      When the applicant changes that field and leaves it
      Then that field shows no error

  Rule: S8 - No message before the user is done with a field

    @S8
    Scenario: Typing shows no error
      Given the loan step is open
      When the applicant types "1" in "Loan amount" and stays in the field
      Then "Loan amount" shows no error

    @S8
    Scenario: A new form shows no message
      When the applicant opens a new application
      Then no field shows an error or a warning

  Rule: R1 - The draft saves 2 seconds after the last change

    @R1
    Scenario: Save after a pause
      Given the save takes 200 ms
      When the applicant types "Ada" in "Name" of applicant 1
      And 1 second passes
      And the applicant types "Ada L" in "Name" of applicant 1
      Then no save has started
      When 2 seconds pass
      Then one save has started with "Ada L"
      And the status reads "Saving"
      When the save ends
      Then the status reads "Saved"

  Rule: R2 - A failed save tries again on the next change

    @R2
    Scenario: The save fails
      Given the save fails
      When the applicant types "Ada" in "Name" of applicant 1 and 2 seconds pass
      Then the status reads "Not saved"
      Given the save works again
      When the applicant types "Ada L" in "Name" of applicant 1 and 2 seconds pass
      Then the status reads "Saved"

  Rule: R3 - Unsaved changes follow the last saved draft

    @R3
    Scenario: Returning to the saved value clears the notice
      Given the last saved draft has "Ada" as the name of applicant 1
      When the applicant types "Adam" in "Name" of applicant 1
      Then "Unsaved changes" shows
      When the applicant types "Ada" in "Name" of applicant 1
      Then "Unsaved changes" does not show

    @R3
    Scenario: The opening values are not the saved draft
      Given the applicant changed "Name" of applicant 1 and the draft was saved
      When the applicant types the opening name again
      Then "Unsaved changes" shows

  Rule: R4 - Discard restores the last saved draft

    @R4
    Scenario: Discard after a save
      Given the applicant typed "Ada" in "Name" of applicant 1 and the draft was saved
      And the applicant then typed "Adam" and left the field
      And "Date of birth" of applicant 1 shows an error
      When the applicant selects "Discard changes"
      Then "Name" of applicant 1 holds "Ada"
      And no field shows an error or a warning
      And "Unsaved changes" does not show

    @R4
    Scenario: Discard twice keeps the saved draft
      Given the draft was saved with "Ada" as the name of applicant 1
      And the applicant then typed "Adam"
      When the applicant selects "Discard changes" twice
      Then "Name" of applicant 1 holds "Ada"

  Rule: R5 - A saved draft renders on the server and hydrates

    @R5
    Scenario: Open a saved draft
      Given a saved draft with the name "Server Ada", open on the applicants step
      When the server renders the application and the browser hydrates it
      Then the server HTML shows the values of the draft
      And after hydration the values and the open step are the same, and the fields validate
      And the browser console shows no hydration error

  Rule: X1 - 500 liabilities

    @X1
    Scenario: Submit with 500 liabilities
      Given the application has 500 liabilities
      When the applicant submits the application
      Then the application is sent

  Rule: X2 - Removing or moving a liability keeps the other rows

    @X2
    Scenario Outline: An operation on the liability list
      Given the application has 500 liabilities, and liability n has the balance (n - 1) x 10
      And "Balance" of liability 10 shows the error "Enter £0 or more"
      When the applicant <operation>
      Then each other liability shows its own balance at its new position
      And the error shows on "Balance" of liability <position>

      Examples:
        | operation                                    | position |
        | selects "Remove" on liability 1              | 9        |
        | selects "Move up" on liability 10            | 9        |

    @X2
    Scenario: Focus stays after a move
      When the applicant selects "Move up" on liability 10
      Then the focus is on "Move up" of liability 9

  Rule: T1 - Path types reach the nested income

    @T1
    Scenario: A nested income path type-checks
      When the code reads the field "applicants.0.employment.1.income.2.amount"
      Then the type check passes
      And the value type is number

    @T1
    Scenario: A path that does not exist is a type error
      When the code reads the field "applicants.0.employment.1.salary"
      Then the type check fails on that line

  Rule: T2 - Nothing is any

    @T2
    Scenario: The types of the form have no any
      When the type tests read the handle state, the slot state and the check entries of every path
      Then none of them is any

---
title: Loan settings
summary: When loans count as due soon, the loan reminder, the credit line for borrowed objects and the loan agreement text.
section: Admin guide
order: 77.5
---
These settings shape [loans in and out](help:loans). Only Admins can see this page.

- **Due soon (days):** a loan that is Out or In is flagged Due soon this many days before its due back date. Starts at 30.
- **List loans in the weekly reminder email:** adds loans due soon or overdue to the weekly email to Admins. The email itself, with its day and hour, is switched on in [Features](help:settings-features). On at install.
- **Credit line for a new loan in:** the starting credit line for borrowed objects. Write `{lender}` where the lender's name goes. Each loan can change its own.
- **Loan agreement heading and standard terms:** printed on every [loan agreement](help:loan-agreement), under the loan's own conditions. Start lines with 1., 2. and so on for a numbered list. The starting terms are only an example: have your own checked before you rely on them.

Loan numbers are set with the other numbers in [Defaults and numbering](help:settings-defaults): the loan out prefix (`LO-`), the loan in prefix (`LI-`) and how many digits. Changing a prefix only affects new loans.

The **On loan** location, where loaned out objects wait, is created for you in Locations. It can be renamed but not retired, and only loans move objects in and out of it.

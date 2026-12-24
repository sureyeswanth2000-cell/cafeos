# ChaiFlow (cafeos)

Table ordering for a busy tea café. Customers scan a QR code and order from their phone. The owner runs everything from one counter phone, by button or by voice, in English or Telugu. No payment gateway: a table can order as often as it likes, pays one bill at the end, and the owner confirms the payment by hand.

- `/table/4`: the customer's menu, live order status and bill for Table 4. Customers see their order number, the number being prepared now, and how many are before them. English by default; each customer can choose Telugu, and turn on voice updates.
- `/admin`: orders, bills, sales history, stock, menu and QR codes, for the owner and staff

Built with React, Vite, Tailwind CSS and Firebase (Firestore and phone sign-in).

## Try it on your computer

No Firebase project needed. Requires Node 24.12+ and Java 25+.

```sh
npm install
npm run emulators     # terminal 1: local Firebase
npm run seed          # terminal 2: makes +91 9999999999 an owner
npm run dev:local     # then open http://localhost:5173/admin
```

Sign in with 9999999999. No SMS is sent; the code is printed in terminal 1. Then: **Menu > Add sample menu**, **Tables > 10**, **Open shop**, set stock, and open http://localhost:5173/table/4 in another window. Emulator data is lost when it stops.

## Go live

1. In the [Firebase console](https://console.firebase.google.com), create a project and a **Firestore** database (production mode).
2. **Authentication > Sign-in method**: turn on **Phone**. Under **Settings > SMS region policy**, allow India. Real SMS codes need the pay-as-you-go **Blaze** plan. To try it free, add your number under **Phone numbers for testing**.
3. **Firestore > Start collection** `owners`. Add a document whose ID is the owner's number, like `+919999999999`, with no fields needed. This is the owner. Add staff later inside the app, in the **Staff** tab.
4. **Project settings > Your apps**: add a Web app. Copy `.env.example` to `.env` and fill in its values.
5. Publish:

   ```sh
   npx firebase login
   npm run build
   npx firebase deploy --only firestore:rules,hosting --project YOUR_PROJECT_ID
   ```

6. Open `/admin` on the live site, set the number of tables, and print the QR codes **from there**. They contain the site's address.

## Counter phone

- Use Chrome on Android. Voice commands need the internet and microphone permission.
- Tap **Test Audio** once each time the page is opened. Browsers stay silent until you tap.
- For Telugu announcements, install Telugu in the phone's Text-to-speech settings. Without it the app speaks English.

| Say | What happens |
| --- | --- |
| "100 tea, 60 coffee" | Sets today's stock |
| "Table 4 paid" / "4 paid" | Confirms payment of the table's whole bill |
| "Order 44 ready" / "order 44 paid" | The same, by order number |
| "Table 4 ready" | Tells the customer it is coming |
| "Open orders" | Reads out orders being prepared |

If a table has two orders being prepared when you say "ready", or the command is unclear, the app changes nothing and says so.

## Good to know

- Orders go straight to the kitchen, before payment. Stock is taken at that moment, and cancelling an undelivered order puts it back.
- A table that orders again before paying adds to its existing order and keeps its number. After paying, its next order gets a new number. Numbers start from 1 on the first opening of each day. The counter hears "1 more item added to order number 44".
- The waiting count at the top of `/admin` shows only while the shop is open. Closing the shop stops new orders, but unfinished orders and unpaid bills stay until you deal with them.
- **History** shows one day, the last 7 days, or any dates and times you choose. Sales count on the day they are paid, and everything a table pays together is one order. Bills closed with "Left without paying" are not counted.
- The bill on a customer's phone covers orders from that phone. The counter's bill covers the whole table.
- Staff can handle orders, bills and stock, open or close the shop, and see prices and sales. Only the owner can change the menu, prices, tables and staff. `firestore.rules` enforces this.
- Customers' phones can read only the waiting numbers in `queue`, never other people's names, tables or items.
- Customers do not sign in, so anyone with a table link can place an order while the shop is open. Cancel any that look fake. `firestore.rules` stops them changing prices, stock or order status.
- An order can have up to 6 different items, 20 of each. For more, order again; it joins the same order.

## Code

| Path | What |
| --- | --- |
| `src/pages/TablePage.tsx` | Customer screen |
| `src/pages/AdminPage.tsx`, `src/admin/` | Owner sign-in and dashboard |
| `src/lib/store.ts` | All reads and writes to Firestore |
| `src/lib/voice.ts` | Turns speech into commands |
| `src/lib/messages.ts` | What the counter says out loud, English and Telugu |
| `src/lib/customer-text.ts` | What customers read and hear, English and Telugu |
| `firestore.rules` | Who can do what |

`npm test` checks the voice commands. `npm run test:rules` checks the security rules (needs Java 25+).

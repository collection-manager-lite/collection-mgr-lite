/** The screenshots in the carousel (public/screens/), in order. Desktop shots are 16:10, phone shots 600 px wide. */
export interface Screen {
  src: string;
  title: string;
  caption: string;
  area: "Collection management" | "Digital assets" | "Public website" | "Open API" | "Staff roster" | "Phone";
}

export const screens: Screen[] = [
  { src: "/screens/dashboard.webp", area: "Collection management", title: "Every object at a glance", caption: "Six cards follow each object from arrival to exit, with what needs doing next." },
  { src: "/screens/objects-list.webp", area: "Collection management", title: "Find anything fast", caption: "Search, sort and filter every column. Chips show records that need attention." },
  { src: "/screens/object-record.webp", area: "Collection management", title: "The object record", caption: "Core record, condition, location, barcode and history on one page. Fold away the cards you do not need." },
  { src: "/screens/loan-out.webp", area: "Collection management", title: "Loans in and out", caption: "Borrowers, dates, insurance values and a printable loan agreement." },
  { src: "/screens/stocktake.webp", area: "Collection management", title: "Stocktake", caption: "Scan a room with a phone; misplaced and missing objects are flagged for review." },
  { src: "/screens/collection.webp", area: "Collection management", title: "Collections", caption: "Group objects by the collection they arrived in." },
  { src: "/screens/labels.webp", area: "Collection management", title: "Barcode labels", caption: "Print Code 128 or QR labels on standard Avery sheets." },
  { src: "/screens/user-fields.webp", area: "Collection management", title: "User fields", caption: "Add the fields your collection needs in Settings. No developer or new software build needed." },
  { src: "/screens/object-media.webp", area: "Digital assets", title: "Images and media", caption: "Images, video and PDF attachments, each with its own visibility and rights." },
  { src: "/screens/import.webp", area: "Digital assets", title: "Bring your data", caption: "Import a spreadsheet and a zip of images, with a dry run before anything changes." },
  { src: "/screens/website-home.webp", area: "Public website", title: "Your public website", caption: "A fast static site of your Public records, published with one click." },
  { src: "/screens/website-object.webp", area: "Public website", title: "Object pages", caption: "Images, details, stories and rights for every Public object." },
  { src: "/screens/open-api.webp", area: "Open API", title: "Open API and IIIF", caption: "A read only REST API and IIIF manifests, switched on when you want them." },
  { src: "/screens/roster-week.webp", area: "Staff roster", title: "Staff roster", caption: "Who is on which duty and when, with unavailable time and clash warnings. Optional and off by default." },
  { src: "/screens/dashboard-dark.webp", area: "Collection management", title: "Light and dark", caption: "Every screen works in light and dark mode, with your own branding." },
];

export const phoneScreens: Screen[] = [
  { src: "/screens/phone-dashboard.webp", area: "Phone", title: "The dashboard on a phone", caption: "The same six stage cards, one under another." },
  { src: "/screens/phone-object.webp", area: "Phone", title: "Object records on a phone", caption: "Look up any object by number or by scanning its label." },
  { src: "/screens/phone-stocktake.webp", area: "Phone", title: "Stocktake on a phone", caption: "Scan labels with the camera; misplaced objects are flagged." },
  { src: "/screens/phone-offline.webp", area: "Phone", title: "Keeps working offline", caption: "Scans wait safely on the phone while there is no signal." },
  { src: "/screens/phone-synced.webp", area: "Phone", title: "Synced when you are back", caption: "Waiting scans are sent automatically once the connection returns." },
  { src: "/screens/phone-stocktake-report.webp", area: "Phone", title: "Stocktake results", caption: "Found, missing and misplaced totals as soon as the stocktake is finished." },
  { src: "/screens/phone-loan.webp", area: "Phone", title: "Loans on a phone", caption: "Overdue loans stand out." },
  { src: "/screens/phone-roster.webp", area: "Phone", title: "Your duties on a phone", caption: "Staff see their duties in an Agenda, with Messages one tap away." },
  { src: "/screens/phone-objects.webp", area: "Phone", title: "Search on a phone", caption: "The same filters as the desktop." },
  { src: "/screens/phone-object-dark.webp", area: "Phone", title: "Dark mode", caption: "Follows your phone's light or dark setting." },
];

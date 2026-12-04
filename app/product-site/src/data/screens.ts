/** The screenshots in the carousel (public/screens/), in order. Desktop shots are 16:10, phone shots 600 px wide. */
export interface Screen {
  src: string;
  title: string;
  caption: string;
  area: "Collection management" | "Digital assets" | "Public website" | "Open API" | "Phone";
}

export const screens: Screen[] = [
  { src: "/screens/objects-list.webp", area: "Collection management", title: "Find anything fast", caption: "Search, sort and filter every column. Chips show records that need attention." },
  { src: "/screens/object-record.webp", area: "Collection management", title: "The object record", caption: "Core record, condition, location, barcode and history on one page." },
  { src: "/screens/loan-out.webp", area: "Collection management", title: "Loans in and out", caption: "Borrowers, dates, insurance values and a printable loan agreement." },
  { src: "/screens/stocktake.webp", area: "Collection management", title: "Stocktake", caption: "Scan a room with a phone; misplaced and missing objects are flagged for review." },
  { src: "/screens/collection.webp", area: "Collection management", title: "Collections", caption: "Group objects by the collection they arrived in." },
  { src: "/screens/labels.webp", area: "Collection management", title: "Barcode labels", caption: "Print Code 128 or QR labels on standard Avery sheets." },
  { src: "/screens/story-editor.webp", area: "Digital assets", title: "Stories and media", caption: "Images, video, PDF attachments and stories, each with its own visibility." },
  { src: "/screens/import.webp", area: "Digital assets", title: "Bring your data", caption: "Import a spreadsheet and a zip of images, with a dry run before anything changes." },
  { src: "/screens/website-home.webp", area: "Public website", title: "Your public website", caption: "A fast static site of your Public records, published with one click." },
  { src: "/screens/website-object.webp", area: "Public website", title: "Object pages", caption: "Images, details, parts and rights for every Public object." },
  { src: "/screens/open-api.webp", area: "Open API", title: "Open API and IIIF", caption: "A read only REST API and IIIF manifests, switched on when you want them." },
  { src: "/screens/dashboard-dark.webp", area: "Collection management", title: "Light and dark", caption: "Every screen works in light and dark mode, with your own branding." },
];

export const phoneScreens: Screen[] = [
  { src: "/screens/phone-stocktake.webp", area: "Phone", title: "Stocktake on a phone", caption: "Scan labels with the camera; misplaced objects are flagged." },
  { src: "/screens/phone-offline.webp", area: "Phone", title: "Keeps working offline", caption: "Scans wait safely on the phone while there is no signal." },
  { src: "/screens/phone-synced.webp", area: "Phone", title: "Synced when you are back", caption: "Waiting scans are sent automatically once the connection returns." },
  { src: "/screens/phone-loan.webp", area: "Phone", title: "Loans on a phone", caption: "Overdue loans stand out." },
  { src: "/screens/phone-filters.webp", area: "Phone", title: "Search on a phone", caption: "The same filters as the desktop." },
];

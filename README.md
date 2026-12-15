<p align="center">
  <img src="logo.svg" alt="PakBlood logo" width="96" />
</p>

<h1 align="center">PakBlood</h1>

<p align="center">
  Verified donor directory, live blood bank stock, 90-day cooldown lock and urgent appeals<br/>
  for the Rawalpindi &amp; Islamabad twin cities.
</p>

---

## Overview

PakBlood is a lightweight, single-page web app that connects **hospitals**, **blood donors** and **patients' attendants (receivers)** during blood emergencies. It runs entirely in the browser (plain HTML, CSS and JavaScript) and syncs live through **Firebase Firestore**.

## Features

- **Three role-based logins**, each with its own interface and permissions
- **Blood compatibility matcher**: pick a recipient group and see compatible stock and donors
- **Live blood bank stock** across partner hospitals, with low-stock and out-of-stock flags
- **90-day donor cooldown lock** after every donation
- **WHO-style donor screening** (age 18-65, weight 50 kg or more, recent illness and chronic condition checks)
- **Urgent hospital appeals** with automatic compatible-blood suggestions when the exact group is finished
- **Direct contact**: donors can call or WhatsApp patients' attendants, and receivers can call or WhatsApp compatible donors
- **Inter-hospital urgent requests**: hospitals can ask other hospitals for blood, see their stock and contact them
- **History log** (hospital only) with filters, undo and a printable report
- **Real-time sync** between all open sessions

## Roles and permissions

| Role | Can edit | View only |
|---|---|---|
| **Hospital (Admin)** | Everything: stock, donors, appeals, inter-hospital requests, history tools, reset | Nothing |
| **Donor** | Own donor profile only | Stock, appeals, other donors (phone numbers masked) |
| **Receiver** | Own blood appeals only (post and cancel) | Stock and donors |

Blood Bank History is visible to hospitals only.

## Demo logins

| Role | How to sign in |
|---|---|
| Hospital | Choose any hospital, access code `PakBlood@2026` |
| Donor | Name and phone, e.g. Bilal Ahmed `0301-5123490` |
| Receiver | Any name, any phone with 10+ digits, and an area |

The hospital access code is set in `app.js` (`HOSPITAL_PASSCODE`). Change it before sharing the app.

## Getting started

### 1. Clone

```bash
git clone https://github.com/<your-username>/pakblood.git
cd pakblood
```

### 2. Add your Firebase project

1. Create a project in the [Firebase console](https://console.firebase.google.com/) and enable **Firestore Database**.
2. Register a Web app and copy its config.
3. Replace the `firebaseConfig` object at the top of `app.js`.

### 3. Run locally

The app uses ES modules, so open it through a local web server (opening `index.html` directly will not work):

```bash
# Python
python3 -m http.server 8000

# or Node
npx serve .
```

Then visit <http://localhost:8000>.

## Project structure

```
.
├── index.html     # Login screen and role-based layout
├── style.css      # Styling
├── app.js         # App logic, roles and permissions, Firestore sync
├── logo.svg       # PakBlood logo and favicon
├── LICENSE
└── README.md
```

## Security notice

Role checks and the hospital access code run **in the browser**, so they are suitable for demos and hackathons only. Anyone can read the code and bypass them. Before real-world use:

- Add **Firebase Authentication** (for example phone or email sign-in per role).
- Write **Firestore Security Rules** that enforce each role's permissions on the server.
- Do not trust any value coming from the client without validating it in rules.
- Handle donor phone numbers and health answers as personal data.

## Medical disclaimer

PakBlood is a coordination tool, not a medical device. Donor screening here is a simplified guide. Final eligibility, cross-matching and transfusion decisions must always be made by qualified medical staff and licensed blood banks.

## License

Released under the [MIT License](LICENSE).

# Society Management Mobile App

Cross-platform mobile app (iOS + Android) for housing society billing, loans, members & expense management. Mobile port of [Deshaipet Society Billing Application](https://github.com/prashanth4614/Deshaipet-Society-Billing-Application).

## Features

- **Multi-Society** — manage multiple independent societies from one app
- **Members** — add/edit members, committee roles, share amounts
- **Loan Management** — normal & special loans, EMI calculation, tenure tracking, foreclosure, extra payments with automatic tenure reduction
- **Monthly Billing** — per-member billing with share, loan payments, interest, fines, extra & other payments
- **Bill Book** — bulk PDF receipts (2 per page with cut lines), matching desktop layout
- **Print & Share** — native print preview + PDF share for receipts & reports
- **Metrics Report** — landscape PDF with all billing columns, dynamic "other" columns, grand totals
- **Dashboard** — financial summary, top contributors with category breakdown, highest active loans, monthly trend charts, expense breakdown
- **Expenses** — categorized expenses with document attachments
- **Loan Progress** — visual progress bars with extra payment spikes, tenure savings, original vs current schedule comparison
- **Logo Upload** — society logo in settings, reflected in all PDF receipts
- **Search & Filter** — search members/loans by name/phone, filter loans by type (normal/special) and status (active/upcoming/completed)
- **Role-Based Access** — admin gets full CRUD, member gets read-only
- **Telugu Support** — English + Telugu translations for receipts

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React Native + Expo (TypeScript) |
| Routing | expo-router (file-based) |
| Backend | Supabase (PostgreSQL + Auth + Storage) |
| UI | react-native-paper (Material Design 3) |
| PDF | expo-print + expo-sharing |
| Architecture | Offline-first (SQLite cache planned) |

## Project Structure

```
society-billing-app/
├── app/                    # expo-router file-based routing
│   ├── (auth)/             # Login, Register, Forgot Password
│   ├── (setup)/            # Society setup wizard
│   └── (main)/             # Bottom tab navigator
│       ├── (dashboard)/    # Dashboard with analytics
│       ├── (members)/      # Member list, detail, billing
│       ├── (billing)/      # Monthly billing table + report
│       ├── (loans)/        # Loan list, detail, add
│       ├── (expenses)/     # Expenses + documents
│       └── (more)/         # Settings, society select, metrics
├── src/
│   ├── types/              # TypeScript interfaces
│   ├── lib/                # Supabase client, constants
│   ├── services/           # Business logic (auth, society, member, loan, billing, PDF)
│   ├── providers/          # Auth, Society, Sync, Theme context providers
│   ├── components/         # Reusable UI components
│   └── i18n/               # English + Telugu translations
├── supabase/migrations/    # SQL schema + RLS policies
├── scripts/                # Desktop DB migration tool
└── eas.json                # EAS Build config
```

## Getting Started

### Prerequisites

- Node.js 18+
- Expo CLI (`npm install -g expo-cli`)
- Supabase project ([supabase.com](https://supabase.com))

### Setup

1. **Clone & install**
   ```bash
   git clone https://github.com/prashanth4614/Society-Management-Mobile-App.git
   cd Society-Management-Mobile-App/society-billing-app
   npm install
   ```

2. **Configure Supabase** — update credentials in `src/lib/supabase.ts`

3. **Run migrations** — execute SQL files from `supabase/migrations/` in order (000, 001, 002) in Supabase SQL Editor

4. **Create storage bucket** — in Supabase Dashboard → Storage → New Bucket → name: `logos`, public: true

5. **Start dev server**
   ```bash
   npm start
   ```

### Commands

```bash
npm start              # Start Expo dev server
npm run android        # Start on Android
npm run ios            # Start on iOS
npx tsc --noEmit       # TypeScript check
eas build --platform android --profile preview  # Build APK
```

## Migrate from Desktop App

Transfer data from the desktop SQLite database to mobile:

```bash
export SUPABASE_SERVICE_KEY="your-service-role-key"
node scripts/migrate-desktop-db.js /path/to/society.db your-email@example.com
```

This creates a new society with all members, loans, monthly data, expenses, and settings from the desktop database. Open the app and switch to the migrated society.

## PDF Outputs

| Type | Description |
|------|-------------|
| **Receipt** | Single member receipt with 2-column payment details layout |
| **Bill Book** | Bulk receipts, 2 per page with ✂ cut lines |
| **Metrics Report** | Landscape table with all billing columns + dynamic other payments |

All PDFs include society logo (if uploaded), header with registration number, and match the desktop app's layout.

## Screenshots

_Coming soon_

## License

MIT

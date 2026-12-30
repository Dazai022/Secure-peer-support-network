# Secure Peer Support Network with Zero-Knowledge Verified Responders

A Next.js peer support demo with BBS+ zero-knowledge proofs for volunteer credentials and browser-side AES-GCM chat encryption.

## 🚀 Features

- **Support Seekers**: Start anonymous chat rooms with zero account creation or tracking.
- **Volunteers**: Join support rooms with an unlinkable BBS proof of an issuer-signed credential, disclosing only the requested eligibility claim.
- **Admin Issuer**: Issue BBS-signed credentials stored in client-side IndexedDB; holders derive randomized selective-disclosure proofs in the browser.
- **Chat Encryption**: AES-128-GCM client-side encryption. A random 256-bit room secret must be shared with the responder through a trusted private channel; the server never receives it.
- **100% Vercel & Serverless Ready**: Rebuilt using Next.js App Router with polling-based real-time API routes. Zero native C++ or custom WebSocket server dependencies.

---

## 🛠️ Tech Stack

- **Framework**: Next.js 15 (App Router, React 19)
- **Styling**: Tailwind CSS v4
- **Cryptography**: BBS+ signatures and zero-knowledge proofs, Web Crypto API AES-GCM
- **Authentication**: JWT (`jose` library)
- **Client Storage**: IndexedDB
- **Database (Optional)**: Supabase / PostgreSQL (includes automatic in-memory fallback for zero-config demo mode)

---

## 📁 Project Structure

```
secure-peer-support/
├── src/
│   ├── app/
│   │   ├── admin/page.tsx         # Admin Portal (Issue Credential)
│   │   ├── seeker/page.tsx        # Seeker Portal (Start Chat)
│   │   ├── volunteer/page.tsx     # Volunteer Portal (ZK Proof & Join)
│   │   ├── api/
│   │   │   ├── admin/issue-credential/route.ts
│   │   │   ├── challenge/route.ts
│   │   │   ├── chat/messages/route.ts
│   │   │   ├── chat/room/route.ts
│   │   │   └── verify-proof/route.ts
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx               # Landing Page
│   ├── components/
│   │   ├── Chat.tsx               # Encrypted E2EE Chat Component
│   │   ├── CredentialCard.tsx     # Credential Card Component
│   │   └── ProofStatus.tsx        # ZK Pipeline Status Component
│   └── lib/
│       ├── credentials/bbs.ts     # Verifiable Credential Engine
│       ├── crypto/                # AES-GCM & ECDH Web Crypto
│       ├── db/supabase.ts         # DB Client (with Demo Fallback)
│       ├── storage/indexeddb.ts   # IndexedDB Client Storage
│       ├── jwt.ts                 # JWT Token Signing/Verification
│       ├── types.ts               # TypeScript Interfaces
│       └── zk/prover.ts           # ZK Proof Prover & Verifier
├── database/
│   └── schema.sql                 # Optional Supabase Schema
├── package.json
├── next.config.ts
├── tsconfig.json
└── vercel.json
```

---

## 🌐 Deploy to Vercel

1. Push this repository to GitHub.
2. Go to [Vercel](https://vercel.com) and click **Add New Project**.
3. Import your repository.
4. Click **Deploy**! (Zero extra configuration required for demo mode).

---

## 💻 Local Development Setup

Set `ADMIN_PASSWORD`, `CREDENTIAL_ISSUER_PUBLIC_KEY`, and `CREDENTIAL_ISSUER_PRIVATE_KEY` before running the app. The issuer keys are base64 encoded BLS12-381 BBS keys. Generate a pair once with `generateIssuerKeyPair()` from `src/lib/credentials/bbs.ts` in a trusted local script, then keep the private key server-side. Existing ECDSA issuer keys and credentials are incompatible with BBS and must be replaced. Credential verification and issuance fail closed if the trusted keys or admin password are not configured.

The BBS proof discloses the requested eligibility claim (for example, `age_verified:true`) and proves knowledge of a valid issuer signature over the full credential. The room ID, proof type, and one-time challenge are bound into the proof's presentation header.

The current nonce store is in-memory and is suitable only for a single-process demo. Use an atomic shared database store before deploying multiple serverless instances.

```bash
# 1. Install dependencies
npm install

# 2. Run development server
npm run dev

# Open http://localhost:3000 in your browser
```

---

## 🧪 Testing the Flow

1. Visit `/admin` → Click **Issue & Sign Credential**.
2. Visit `/seeker` → Click **Start Anonymous Chat Room** (Copy the generated Room ID).
3. Visit `/volunteer` → Enter the Room ID → Click **Generate ZK Proof & Join Chat**.
4. Both parties are now connected in an End-to-End Encrypted chat!

# FindLink

Educational institutions, public spaces, and large events frequently experience cases of lost and misplaced belongings, such as identification cards, electronic devices, wallets, books, and personal accessories. Identifying and returning these items to their rightful owners is often a manual and time-consuming process, as lost and found reports are maintained separately and matching information is difficult.

Develop an AI-powered Lost & Found platform that intelligently connects lost-item reports with found-item submissions by analysing images, descriptions, timestamps, and locations. The system should autonomously identify potential matches, verify ownership through relevant questions, notify users about possible matches, and facilitate the recovery of belongings through a coordinated agentic workflow.

Follow the attached blueprint ("CampusTrace AI" – 4-Agent Lost & Found Platform). From it:
- A clean web app with two main tabs ("I Lost Something" and "I Found Something") plus an "Admin / Live Agent Feed" panel on the side so judges can watch the AI agents collaborate in real time.
- 4-step agentic workflow:
  1. Vision & Metadata Extractor Agent: user uploads a photo (e.g. ID card, earbuds case, water bottle) with a short note; a multimodal LLM extracts structured JSON tags: category, brand, primary_color, distinctive_marks (scratches, stickers, engravings), location, timestamp.
  2. Smart Matching Agent: compares new Lost reports against Found reports using semantic similarity, visual attributes, location proximity (e.g. Library, Canteen, Block A) and time window, producing a Match Confidence Score (0–100%) with reasoning.
  3. Anti-Fraud Verification Agent: instead of revealing the exact photo or private details of a found item, it inspects the finder's photo and generates 2 secret verification questions based on hidden details (e.g. "What colour is the sticker on the back?" or "What are the last 4 digits on the ID?"), saved and hidden from public view. The claimant answers them in a chat box; the agent grades answers as Verified vs. Rejected to unlock the item.
  4. Recovery Coordinator Agent: once verified, triggers an instant match alert (in-app notification + simulated email/SMS card) and generates a safe handover spot and time (e.g. "Meet at Student Activity Center Desk at 4:00 PM").
- Found Item form: photo + location + time → LLM extracts public description + 2 hidden verification questions.
- Lost Item form: photo or text description → compares against all Found items and returns the top match with confidence percentage and reasoning.
- Ownership Verification modal/chat when a match is found.
- "Live Agent Logs" sidebar with step-by-step status badges (e.g. "[Vision Agent] Extracted 6 attributes...", "[Matcher Agent] 94% match found...", "[Verifier Agent] Generating security check...").
- Pre-seed 6 realistic Found items typical on campus: a OnePlus Nord phone, a black boAt earbuds case, a student ID card, a Casio watch, a blue backpack, keys with a Marvel keychain.
- It's for a fast hackathon demo: keep setup zero-friction (no complex auth needed), use a fast multimodal model (e.g. Gemini 2.5 Flash).

Build a real working app, not a clickable prototype.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://event-recovery-radar.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/3a16d218-15fb-40c8-9836-78ccef34a6ad).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

# The Connectome

**An interactive map of the whole CyberTrails website, and the first thing a visitor sees. I conceived the design, the movement and the mechanism behind it.**

<p align="center">
  <img src="connectome-cover.webp" alt="The Connectome: a glowing central core with branches reaching out to twelve bulbs, one for each part of the website" width="720">
</p>

> **Watch it move:** [connectome.mp4](connectome.mp4)

---

## What a connectome is

In neuroscience, a **connectome** is a complete map of the connections in a nervous system: every part, and every link between the parts. The word names the whole wiring diagram rather than any single piece.

## What it is in CyberTrails

In CyberTrails, the Connectome is that idea applied to a website. It is a living map of everything on the site and how it connects. The core in the centre is CIPHER, the security-first AI assistant I am building. Each bulb around it is one part of the site, and each branch is a page or piece of content inside that part. It is a map of the **website**. It does not show how CIPHER works inside.

## Purpose, intention and goals

**Purpose.** To replace the usual menu and list of links with one picture that shows the whole body of my work at once.

**Intention.** A visitor should see how the work is connected before reading any of it. Security, projects, publications, credentials and CIPHER are one body of work, and the map shows that. I wanted people to explore it, not scroll past it.

**Goals.**
1. Let any visitor, such as a hiring manager, a peer or a student, find the right page in one touch.
2. Show the breadth of the work and the way it connects, honestly, with unfinished parts marked as unfinished.
3. Grow with the site. New work becomes a new branch without redesigning anything.
4. Stay readable and usable on a computer and on a phone, and respect visitors who turn animation off.

## Design, movement and mechanism: mine

I originally conceived the Connectome: its look, how it moves, and how it works. The Builder chats (AI engineering assistants) wrote the code at my direction. I set the rules and approved every change.

**Design.** A glowing core with branches reaching out to twelve bulbs, drawn as a living tree. The look is fixed, and I decide any change to it.

**Movement.** There are two ways to explore:

| View | What it does |
|---|---|
| **Tree** | The site as a rooted tree on its stand. Names stay still and readable, and every link works. |
| **Free graph** | Drag any bulb and the rest follows, like a force graph. Let go and it settles back. |

Visitors who set *reduce motion* on their device get a still picture with no animation.

**Mechanism.** Touch a bulb and a short reading card opens, with a button to that page. The branches under a bulb are the pages inside it.

## How it works

- **Rendering.** The map is drawn live in WebGL with Three.js r170, included in the repository with no CDN. A shader draws the glow, the branches and the light along them.
- **Two views.** The tree is the default. In the Interactive Graph the nodes can be dragged, and the layout settles again around them.
- **Movement.** The tree sways. The core swells and pulses, each bulb pulses, and light travels along the main branches. Visitors who set *reduce motion* get a still version.
- **Using it.** Select a bulb and a panel opens, listing that bulb's pages and sections with a link to the full page. CIPHER's panel lists its seven branches, and each one links to its section of the CIPHER page. Following a link opens the page, and the browser's back button returns to the map.

## Assigned links and auto-populate

- **Assigned links.** Every bulb and branch is assigned to a page in one data file, separate from the drawing. The bulb titles, the CIPHER branch list, Contact and Resume are still written by hand there.
- **Auto-populate.** Some lists fill themselves when the page loads, from the website's own data: projects (academic and personal), publications, credentials and About. Add an item to the site and it grows a branch with no redrawing.
- **Planned, not built.** Extending auto-populate to the hand-written lists is planned. It does not exist yet.

## What is in this repository

| Path | What it is |
|---|---|
| `site/connectome/map.js` | The map engine, with its shaders |
| `site/connectome/frame.html`, `frame.css`, `home-map.js`, `guide.js`, `layout.json` | The frame, the page wiring, the help overlay and the fixed bulb layout |
| `site/connectome/assets/` | The base picture the map is drawn from |
| `site/connectome/three170.bundle.js` | Three.js r170 (MIT licence, notice kept in the file) |
| `site/data/home_map.json` | The map's content: bulbs, text and links |

The Connectome shows how the **website** connects. It does not show how CIPHER works inside, and nothing in this repository describes CIPHER's internals. No keys, passwords or private paths are included.

## Built with

Plain HTML, CSS and JavaScript, with WebGL and Three.js r170. There is no framework.

## Credit

The design, the movement and the mechanism are mine. AI coding agents wrote the code and the tests under my direction.

## Honest notes

- Parts of the website are still being built. The Resume bulb is marked *coming soon*.
- The Connectome is a map of my website. It is not CIPHER, and it does not show how CIPHER works.

---

**Mildred Owens** · CyberTrails
[Portfolio and other showcase work](https://github.com/Cyber-Trails)

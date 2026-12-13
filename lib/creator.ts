// Who made this, and where a thank-you can go.
//
// The credit is on the terminal's maker's plate (components/Room.tsx), in the wallet panel (components/Experience.tsx)
// and on the story's last screen (components/Story.tsx). The tip is a plain address to send to from one's own wallet:
// the page never connects to a wallet and never asks for a signature, as the wallet panel promises.

export const CREATOR = { handle: "@0xdegend", url: "https://x.com/0xdegend" };

/** The tip jar. A plain account (no contract), so any EVM network reaches it. public/art/tip-qr.svg holds this same
 *  address: after changing it here, run scripts/tip_qr.py. Setting NEXT_PUBLIC_TIP=off (read when the app is built)
 *  hides the tip everywhere; the credit stays. */
export const TIP = {
  on: process.env.NEXT_PUBLIC_TIP !== "off",
  address: "0x61b3aB3E68CadA76Ed4808E3D712E1F2d42B046F",
};

# How the legs join the body

A Minecraft model is made of boxes, so a bent leg opens a gap between the thigh and the body. Here the skin stretches over that gap.
These are the rules for it, why each one is there, and what was tried before. The code is in `src/model.js` (`sliceRows`,
`addHipSkin`, `addThighSkin`, `hideTop`, `joinLegs`); `scripts/check-moves.mjs` checks the rules in every movement.

One pixel is one pixel of the skin. The body is 12 rows high, a leg too, and both are 4 deep: 2 columns of a side belong to the
back, 2 to the front.

## The rules

| | Rule | Why |
|---|---|---|
| 1 | Something stretches only where a gap would open. Where the two fold together, they just go into each other. | Pulled along both ways, the body caved in at the front when it bent forward. |
| 2 | A leg swinging **forward** opens a gap at the back: the **body's back** stretches down to the thigh. | It reads as the seat rounding. Stretching the thigh up instead looked as if the hip had slipped down. |
| 2a | Both halves of the back stretch **as far as the one that needs it most**. The other thigh isn't pulled: the skirt lies over its back, along the thigh. | While walking, each half stretched by itself and the hem went up and down in a step between the legs. |
| 2b | The body goes along with a leg up to 60°, then less and less, and never past 80° (`HIP_EASE`, `HIP_MOST`). The thigh's two rows bend by the rest. | Past 90° the hem was pulled under the body: each kick of `cossack` drew the back in by a pixel and let it out again. |
| 3 | A leg swinging **back** opens a gap at the front: the **thigh's front** stretches up to the body. | Otherwise the front of the skirt went along with the leg (ballet). |
| 4 | The body's front never moves with the legs. | See 1; rule 3 closes the gap that would leave. |
| 5 | The body stretches over its last **5 rows** (`HIP_ROWS`), each the same amount. | That is where Arii's skirt meets the shirt, so the hip starts there. Fewer rows made the plaid long and the bend sharp, 7 reached into the shirt. |
| 6 | The thigh stretches over its first **2 rows** (`THIGH_ROWS`). | Those are bare skin; below them are the socks and the bow. |
| 7 | A leg **turning** or **tilting sideways** pulls nothing: the thigh's two rows twist by themselves. | The back was dragged along in 130 of the 159 movements, by up to 2.6 pixels. |
| 8 | Along the sides, the 2 back columns go with the back and the 2 front ones with the front, all the way. | A strap down the thigh (Arii's) has to run on unbroken. Going over bit by bit broke it and left a hole halfway. |
| 9 | What follows the leg sits exactly on the thigh's edge, never part of the way. | Part of the way broke the strap by 0.36 pixels even while standing. |
| 10 | Everything changes gradually with the leg's angle, nothing switches. | A quick change jerked the skirt at every step (`twoStep`). |
| 11 | The seam doesn't show. The body laps over the thigh by 0.05 pixels and turns in underneath, in the colours of its sides; its underside and the thigh's top are drawn behind everything here. | From below, the underside was a thin dark line. |
| 12 | Between the legs, the hidden corner of the thigh's top has the colour and the light of the thigh's back. | It shows from behind when one leg is ahead, and was a light triangle. |

## Exceptions
In a few movements the legs' joints move up into the body (campfire, meditate, coolSit, lean, lieBack, lieDown). From 3 pixels on
(`HIP_IN`) the leg and the body keep to themselves, in between it goes gradually. There the strap doesn't meet, and some of the
thigh's top can show.

## Tried and dropped
- Stretching the thigh for a leg that comes forward: crude, crooked at the corners, and the hip seemed to sink.
- Stretching 1, 3 or 7 rows of the body.
- Front and back both following the leg.
- Softening the moment when the other leg takes over as the one further ahead (rule 2a): no difference in the fast runs.
- The middle of the hem following the leg in front (instead of rule 12): it closed the triangle but made a jagged edge.
- Searching for the smallest stretch that closes the gap: the hips jumped by up to 4.8 pixels from one frame to the next.

## Checking a change
`node scripts/check-moves.mjs` goes through all movements: no gap at any pixel along the sides, the front stays, the back isn't
dragged sideways, the strap runs on, and `twoStep` doesn't jerk. Numbers miss things, so look too: from the side, from behind and from
below, standing still as well as moving, with Arii and with Ope. To find holes, paint the faces that should be hidden (the thigh's top,
the body's underside) in a loud colour and see whether any of it shows.

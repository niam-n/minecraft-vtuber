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
| 2a | Both halves of the back stretch **as far as the one that needs it most**. The other thigh isn't pulled: the skirt lies over its back, along the thigh. That is for the back only: a side goes as far as its own leg takes it, and just its last column slants down to the back's corner. | While walking, each half stretched by itself and the hem went up and down in a step between the legs. When the sides came along too, they bent the strap. |
| 2b | The body goes along with a leg up to 60°, then less and less, and never past 80° (`HIP_EASE`, `HIP_MOST`). The thigh's two rows bend by the rest. | Past 90° the hem was pulled under the body: each kick of `cossack` drew the back in by a pixel and let it out again. |
| 2c | The back goes down with a leg at once, but stays there for 0.8 seconds (`HIP_HOLD`) and only then goes up, gently (`HIP_BACK`). | While walking, it went up by a pixel between two steps and was thrown down again when the legs changed over. A step takes less than 0.8 seconds, so the next leg arrives before the back has let go. The price: after stopping, the back is up again only after about a second and a half. |
| 3 | A leg swinging **back** opens a gap at the front: the **thigh's front** stretches up to the body. | Otherwise the front of the skirt went along with the leg (ballet). |
| 4 | The body's front never stretches or bends with the legs. It only turns along a little when a leg twists (rule 7). | See 1; rule 3 closes the gap that would leave. |
| 5 | The body stretches over its last **5 rows** (`HIP_ROWS`), each the same amount. | That is where Arii's skirt meets the shirt, so the hip starts there. Fewer rows made the plaid long and the bend sharp, 7 reached into the shirt. |
| 6 | The thigh stretches over its first **2 rows** (`THIGH_ROWS`). | Those are bare skin; below them are the socks and the bow. |
| 7 | A leg **tilting sideways** doesn't pull the body along. A leg's **twist** is shared out: the body's 5 rows and the thigh's first 3 (`TWIST_ROWS`) each take an equal part. The buttock turns with its leg, nothing at the waist, nothing between the legs. | When the back followed the leg all the way, it was dragged along in 130 of the 159 movements. Then it was kept still, and the whole twist was left to 2 or 3 rows of the thigh, which were wrung like a towel: 53° in the yoga pose. A person's buttock goes along as well. Now it is about 7° a row. |
| 8 | Along the sides, the 2 back columns go with the back and the 2 front ones with the front, all the way. | A strap down the thigh (Arii's) has to run on unbroken. Going over bit by bit broke it and left a hole halfway. |
| 9 | What follows the leg sits exactly on the thigh's edge, never part of the way. | Part of the way broke the strap by 0.36 pixels even while standing. |
| 9a | On the outer sides both ends of the seam are in one place, whatever the leg does. When it goes back, the back half of the thigh's side stretches from the body's edge like the front does, all but the last column. | The thigh's edge used to slide up into the body there, and a strap was a little off where it came out. |
| 9b | A thigh starts to turn gently: over its first 2 rows it goes from the body's direction into its own along an S. | It started all at once, right at the seam. Both ends of the strap met, but it had a kink there and still looked like two pieces. |
| 9c | The thigh's first 2 rows don't tilt sideways as far as the hem reaches down on them. | They came off the hem: the back stood open by up to 1 pixel, and at a run the thigh's corner came out through the body's side. Never tilting at all bent the whole leg when the legs go wide. Bending within one row (instead of 2) folds the strap. |
| 9d | What is raised on a thigh keeps its shape: a whole row of it turns as one piece. | Skin can be wrung a little, a bow or the rim of a stocking can't: they turned into spikes. |
| 9e | Down the thigh there is a bone at every half row (then every row), each turned by its own part of the twist. | Blending straight from "not twisted" to "twisted" pinched the thigh right under the hem, to 3.3 px of its 4 in the yoga pose, so it came away from the buttock. |
| 9f | Sideways is like forwards and back: when the leg goes far out (from 30 degrees on), the corner it goes towards folds into the body and the opposite edge stretches. Forward and out: the front outer corner folds, the back one keeps to the buttock. It folds half way. | Kept on the body's edge, the outer side was squeezed. All corners on that side folding left a bit of the buttock hanging loose; folding all the way came out above the skirt. |
| 10 | Everything changes gradually with the leg's angle, nothing switches. | A quick change jerked the skirt at every step (`twoStep`). |
| 11 | The seam doesn't show. The body laps over the thigh by 0.05 pixels and turns in underneath (on the sides only towards the corners; in between, it is the thigh that goes on under the body), in the colours of its sides; the raised layer hangs as low as the lap; its underside, the part that turns in and the thigh's top are drawn behind everything here, in this order from the back. | From below, the underside was a thin dark line. A lap across the strap went on straight where the strap turned, and left a step of 0.02 pixels. The raised skirt ended above the lap, which looked like a slit under the hem from close below. The part that turns in was drawn before the thigh: seen at a slant, a strap had a small notch on one side and a spur on the other. |
| 12 | Between the legs, the hidden corner of the thigh's top has the colour and the light of the thigh's back. | It shows from behind when one leg is ahead, and was a light triangle. |

## Exceptions
In a few movements the legs' joints are somewhere else than under the body (campfire, meditate, coolSit, lean, lieBack, lieDown). From
3 pixels on (`HIP_OFF`), in whichever direction, the leg and the body keep to themselves; under half a pixel they hold on, in between it
goes gradually. There the strap doesn't meet, and some of the thigh's top can show. (Only the way up used to count: in `meditate` the
joints are up by 1.2 pixels but 6 to the front, and the skin was stretched all the way there.)

Why they are like that: these six come from the emote library and were made for a model without knees. To sit or cross its legs, the
whole leg is moved away from the hip, by 4 to 10 pixels, and stands for the shin alone; there is no thigh (`lieDown` only on the way
down, lying there its legs are in place). None of the six bends a knee,
and none of the 34 library movements that do bend one moves a leg away. The real cure would be to make the poses again with knees: the
joint back at the hip, the thigh out, the foot where it is now. Then they would hold on like all others and need no exception. Left as
it is, since they are little used; none of our own movements moves a leg away.

## Known and left
- Yoga, from the front: a corner of the thigh comes through the skirt.
- `punch`, `chop`, `jump`: up to 0.25 pixels open at the back for a moment.
- The two sides of the back's edge aren't quite level while a leg is twisted: 0.2 pixels in `twoStep`, 0.4 in the
  yoga pose, about 1 in the ninja jump and the sword combo. That comes with rule 7 and hardly shows.

## Tried and dropped
- Other ways to share out the twist (rule 7): all of it in the thigh's first 2 rows, evenly down to the knee (it is folded there: spikes
  came out), 1 or 3 rows of the body instead of 5.
- Stretching the thigh for a leg that comes forward: crude, crooked at the corners, and the hip seemed to sink.
- Stretching 1, 3 or 7 rows of the body.
- Front and back both following the leg.
- Softening the moment when the other leg takes over as the one further ahead (rule 2a): no difference in the fast runs.
- The middle of the hem following the leg in front (instead of rule 12): it closed the triangle but made a jagged edge.
- Searching for the smallest stretch that closes the gap: the hips jumped by up to 4.8 pixels from one frame to the next.

## Checking a change
`node scripts/check-moves.mjs` goes through all movements: no gap at any pixel along the sides, the front stays, the back isn't
dragged sideways, the strap runs on, `twoStep` doesn't jerk, and the back doesn't go up and down with the steps. Numbers miss things, so look too: from the side, from behind and from
below, standing still as well as moving, with Arii and with Ope. To find holes, paint the faces that should be hidden (the thigh's top,
the body's underside) in a loud colour and see whether any of it shows.

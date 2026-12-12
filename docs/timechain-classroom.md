# Teaching Bitcoin in the Timechain Sphere

Start with a question. “Anyone can copy a payment. Can they also change the amount?” Let learners commit to an answer before touching the controls. Use the public examples in the exhibit. Never ask for a wallet, seed or private key.

## First visit

At the Sphere door, walk up to the keypad on the right. Press **Space** or tap **Use keypad**. Choose **9**, then enter **2100**, the first four digits of 21,000,000. The last zero opens the door. This code is a public puzzle. Inside, face the floating blue curve and choose **Try it →**. Let the learner act as the computer checking Alice’s payment. Give them time to guess before the edit and ask which marker moved when they undo it. Ask them to show where Alice’s secret stayed. The gold coin above the cast represents the amount in this example.

The eight steps run at the learner’s pace. **Explore** opens the models, **First payment** restarts the exercise and **Room ×** returns to walking. For a group prediction, use **Explore → Class**.

## A ten-minute visit

1. **First 90 seconds** — Walk to the blue circle, look up from a gold chevron and choose **Focus → 90s tour**. Let learners orbit the projection. Ask them to remember the difference between a line, a grid and a cloud of dots.
2. **Minutes 2–3** — Choose **End tour → Add**. Drag Q and predict where the sum will appear. Follow the third intersection down or up to its reflection. Try **P = Q** and **Q = −P**. The latter returns the identity, a special point with no ordinary x and y.
3. **Minutes 4–5** — In **Clock**, start at 10. Add one hour until 12 wraps to zero. Step through the three primes. Choose **Grid** and find the third intersection at (25, 25). Ask what replaces reflection when the only y values run from 0 to 42. The answer is (25, 18), since 25 + 18 leaves remainder zero.
4. **Minutes 6–7** — Choose **Bitcoin**. Challenge learners to make 13G. Hide the hint until needed. The decomposition is 8G + 4G + G. Turn the display sideways and ask what depth means. Then open **Lesson → Keys → 256 bits** to compare with a full-size public example.
5. **Minutes 8–9** — In **Sign**, pause at the match. In a class, use **Class → Present** and have others choose **Class → Follow**. Choose **Ask a prediction**, wait for individual answers, then **Reveal**. Solo visitors can advance one step. In **Spend**, compare the two messages. The same signature fails when the committed amount changes. This checks one input signature, leaving other transaction rules for nodes to enforce.
6. **Minute 10** — Return to the opening question. Ask for an explanation in the learner’s own words before showing the recap in **Lesson → Compare**.

## Check understanding without hints

For a first visit, let the learner try the room unaided before teaching. Record where they first stop, what they try and whether they can return to walking. With the exhibit hidden, ask these questions in order. Keep the right column out of view. Score an explanation only when the learner gives the reason.

| Ask | Listen for |
| --- | --- |
| Would zooming far enough into the smooth line reveal the Bitcoin dots? | The arithmetic changes. Bitcoin uses a finite field, and the smooth curve uses real numbers. |
| What does flipping a point do? | It keeps x and negates y. Modulo 43, the negative of 25 is 18. |
| Why does the small grid wrap at both 43 and 31? | The coordinates use 43. The generator returns to the identity after 31 additions. |
| What does the third dimension say about 13G? | The exhibit uses depth to show the multiplier. An actual curve point has no third coordinate carrying the secret. |
| Why can a wallet compute a key quickly? | Doubling and adding use the bits of the scalar. Recovering a random full-size scalar from the point is computationally hard with known classical methods. |
| How does the extra satoshi affect this signature? | This example commits to all outputs. The message and challenge change while the signature stays fixed. |
| Can two conflicting payments both have correct signatures? | Yes. Nodes also check unspent outputs and select a valid history by cumulative work. A signature does not hide payment details. |

Repeat with a different number, such as 11G, to check transfer. A useful goal is six independent explanations out of seven, including the distinctions between real and finite arithmetic and between signature verification and transaction validity. Record missed ideas separately from navigation problems.

## Before a live class

- Check the actual phones and projector at classroom distance. Test portrait, landscape, reduced motion, a full walk around the ring, drag and button controls, and two full tours. Watch for unreadable labels, input delay and frame drops as the device warms.
- Rehearse with two windows in one browser on localhost. This preview shares the class only between tabs or windows in the same browser profile. Join partway through, orbit independently, answer privately, reveal, leave and rejoin. Confirm that ending the presentation restores independent controls.
- The [curve parameters](https://www.secg.org/sec2-v2.pdf), [Schnorr verification rule](https://bips.dev/340/), [Taproot signature message](https://bips.dev/341/) and [published wallet example](https://github.com/bitcoin/bips/blob/master/bip-0341/wallet-test-vectors.json) are the references for the demonstration.

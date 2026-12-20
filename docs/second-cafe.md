# Second café

Create a **new** Blueprint in Render with repository `ashwani0117/2am-cafe`, branch `dev/second-cafe` and path `render.yaml`. Confirm the plan is Free and the only resource being created is a new web service called `twoam-cafe-social`. Leave the existing café and its Blueprint unchanged. Render assigns the public URL after creation.

The branch runs one Node process with its own Socket.IO players, generated host secret and ignored server/second-data directory. It never reads the original café store. Render Free can sleep and lose files across restarts or deployments. Use this server for temporary sessions. Do not copy production data here.

Check /health for HTTP 200 and join from two browsers. Check for **Server OK** on desktop or the green status light on a phone. Use Tools → Invite friends to share the assigned URL. The primary Vercel destination stays unchanged.

## Projecting Gauri’s class

1. On the laptop, open the live café URL with `/?host=true` after the domain, or choose **Tools → Host sign in** in the café. Sign in privately with this service’s `HOST_KEY`. The host session lasts up to eight hours in that tab.
2. Mirror the laptop to the smart board and select **Full screen**. **Copy student link** and the QR code both share the public homepage of the same server. Students enter a name and choose either entry action.
3. The board shows connected student avatars. Each browser tab counts as a connection. **Back to café** opens Gauri’s controls, including help requests, messages and rankings. Return through **Tools → Smart board**. Sign out after class.
4. Use **Menu** for drinks. Find Call Help, Pond Toss and Ambience on the top toolbar, or inside **Tools** on narrow phones. The class display includes everyone in the café. The meeting cabin has four seats.

## Moving and sitting

Guests spawn on separate tiles. Drag the joystick or use WASD to move, tap a desk or either sofa cushion, or press E near furniture. A mint light marks a free seat. Amber marks one in use. Standing up leaves your character in place until you walk away. The server checks how close players come along each move, including kick displacement. An occupied sofa offers its second cushion automatically. Decorative study buddies yield to players.

## West wing meeting cabin

Open **Tools → Meeting cabin** or tap the wooden booth along the west aisle. The four chairs and participant count are shared across the server. Looking inside opens a preview. Select **Join muted** to connect. On leaving, your character returns to the previous spot or the nearest clear tile. A disconnected guest must explicitly rejoin.

* Use HTTPS or localhost. **Turn mic on** requests audio only. Muting releases the microphone. **Share screen** opens the browser picker and sends the selected display without system audio or a camera. One presenter at a time. Desktop Chrome or Edge is recommended for presenting. Phones can listen and watch. **Expand** enlarges the presentation. Escape shrinks it or leaves the room.
* This room is public. Any guest can take an available seat. Keep sensitive content out of view. The app does not record calls. Other attendees could record independently.
* Each pair attempts a direct WebRTC connection using Google's public STUN service. Direct peers may learn each other's IP addresses. If no route is established, that pair switches to the existing Socket.IO connection. Relay media is readable by the server during transit and never written to the café store or chat history. Each speaker sends 16 kHz mono PCM. The presenter sends up to two JPEG frames per second for fallback viewers. This mode is intended for slides and documents. It uses hosting bandwidth.
* Serve one Node process with WebSockets enabled. Keep automatic deployment off during live meetings. A restart disconnects everyone and temporary saves may be lost. The static Vercel build can preview the booth. Its live link must target a server running this branch to use calls.

## Verification

Run `npm test` and `node scripts/build-static.js`. Before sharing a public link, try two networks with two guests and observe the connection indicators. Verify audio both ways, mute, denied permissions, screen sharing, mobile viewing, stop sharing from the browser, a fifth guest denied, and disconnect while presenting. Confirm the browser capture indicators go away after leaving. Test both guests tapping the same cushion and then the same desk. Other café visitors should see occupied chairs and receive no call media.

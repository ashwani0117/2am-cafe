# Second café

Create a **new** Blueprint in Render with repository `ashwani0117/2am-cafe`, branch `dev/second-cafe` and path `render.yaml`. Confirm the plan is Free and the only resource being created is a new web service called `twoam-cafe-social`. Leave the existing café and its Blueprint unchanged. Render assigns the public URL after creation.

The branch runs one Node process with its own Socket.IO players, generated host secret and ignored server/second-data directory. It never reads the original café store. Render Free can sleep and lose files across restarts or deployments. Use this server for temporary sessions. Do not copy production data here.

Check /health for HTTP 200 and join from two browsers. Both should show Café 2 · Live. Use Menu → Invite friends to share the assigned URL. The primary Vercel destination stays unchanged.

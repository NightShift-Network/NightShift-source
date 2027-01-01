# NightShift Static Edition

NightShift that runs entirely in the browser. Host it free on GitHub Pages or Render, and connect it to a Wisp server.

**Try it first: [nightshift-network.github.io](https://nightshift-network.github.io)**

There is nothing to build. This repository is the finished site, generated from [NightShift-source](https://github.com/NightShift-Network/NightShift-source).

## 1. Put it online

### GitHub Pages

1. **Fork** this repository. Name your fork **`username.github.io`**, using your own GitHub username. Any other name puts the site in a subfolder, where it cannot work.
2. In your fork, open **Settings > Pages**. Under **Branch**, choose `main` and `/ (root)`, then save.
3. Wait a minute or two, then open `https://username.github.io`.

A GitHub account has one `username.github.io` site. If you already use yours, connect a custom domain to a fork with any name, or see the other options below.

### Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/NightShift-Network/NightShift-static)

Enter any name for the setup and approve it. You don't need a fork. Render picks your site's address. To update later, choose **Manual Deploy** in Render.

To [set a Wisp server for everybody](#set-one-for-everybody-optional), you need your own copy of the files: fork this repository, then create a **Static Site** from your fork. Leave the build command empty and set the publish directory to `.`

[Render's rules](https://render.com/acceptable-use) ban using it to get around network restrictions, so it could remove your site or suspend your account.

### Your own VPS

If you have a VPS and a domain, use the [full version of NightShift](https://github.com/NightShift-Network/NightShift-proxy) instead. It includes its own server, so you can skip step 2, and it can ask for a password.

### Other hosts

**Check the rules first.** [Vercel](https://vercel.com/legal/acceptable-use-policy), [Netlify](https://www.netlify.com/legal/acceptable-use-policy/), and [Cloudflare](https://www.cloudflare.com/terms/) restrict proxies or VPNs. Browsing goes through your Wisp server and not through them, but they could still remove your site or close your account.

Any static host works if it serves the site from the top of its address. Leave the build command empty and publish the repository's main folder. Settings for Vercel (`vercel.json`) are included.

## 2. Connect a Wisp server

The site asks for a Wisp server the first time you open it. Paste an address that starts with `wss://`.

Don't have one? Follow the [step-by-step guide](https://nightshift-network.github.io/connect/). It uses [ez2wisp](https://github.com/NightShift-Network/ez2wisp), which runs one on your PC, laptop or VPS with one command, and gives you a link that connects this site for you.

You can change servers later in **Settings > Wisp server**. The choice is saved in your browser.

### Set one for everybody (optional)

Edit `config.js` and put your address between the quotes:

```js
window.NIGHTSHIFT_STATIC = {
  wisp: "wss://example.com/your-key/",
};
```

Visitors then use your server without being asked. Anyone who already saved a different server keeps it, and can switch with **Settings > Wisp server > Use site default**.

Before you set one:

- **Use an address that stays the same.** ez2wisp's automatic Cloudflare address changes each time it starts, which would break the site for everyone. Choose your own Cloudflare tunnel or your own domain in its setup instead.
- **Anyone who opens the site can read this address, including its key**, and browse through your server. Websites see that browsing as coming from your server's internet connection, so for a public site, use a VPS instead of your home connection.

## Usage stats

Anonymous usage stats are off by default. You can turn them on to help improve NightShift: visits are then counted by NightShift's own Umami analytics server. The stats include your site's domain name. Visitors can still turn this off in **Settings > Privacy & safety**, and it stays off in browsers that send Do Not Track or Global Privacy Control. To turn it on, change the last line of `config.js`:

```js
window.NIGHTSHIFT_ANALYTICS = true;
```

When it is off, the analytics script is never loaded.

## Updating

The **About** page shows your version number, and says when a newer version is available.

- **GitHub Pages, or Render from your own fork:** open your fork on GitHub and choose **Sync fork**.
- **Render, from the Deploy button:** open your site in Render and choose **Manual Deploy**.

To check, each visitor's browser asks GitHub for the newest version number at most once a day. GitHub can see the visitor's IP address and your site's address, but not what they browse. If an update fixes something important, the new tab page also shows visitors a notice they can dismiss.

With **Sync fork**, your `config.js` change is kept. If you changed other files, GitHub may report a conflict; don't choose to discard your commits unless you have saved a copy of `config.js`.

## Different from the server version

- Search suggestions and password protection are not included, because they need a server.
- `.onion` sites work only if your Wisp server supports them.

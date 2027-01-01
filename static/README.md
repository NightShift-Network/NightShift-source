# NightShift Static Edition

NightShift that runs entirely in the browser. Host it free on GitHub Pages, Vercel or Render, and connect it to a Wisp server.

**Try it first: [nightshift-network.github.io](https://nightshift-network.github.io)**

There is nothing to build. This repository is the finished site, generated from [NightShift-source](https://github.com/NightShift-Network/NightShift-source).

## 1. Put it online

### GitHub Pages

1. **Fork** this repository. Name your fork **`username.github.io`**, using your own GitHub username. Any other name puts the site in a subfolder, where it cannot work.
2. In your fork, open **Settings > Pages**. Under **Branch**, choose `main` and `/ (root)`, then save.
3. Wait a minute or two, then open `https://username.github.io`.

A GitHub account has one `username.github.io` site. If you already use yours, connect a custom domain to a fork with any name, or use another host below.

### Vercel

Fork this repository, then import your fork in Vercel and deploy. Leave the build settings alone.

### Render

Fork this repository, then create a **Static Site** from your fork. Leave the build command empty and set the publish directory to `.`

## 2. Connect a Wisp server

The site asks for a Wisp server the first time you open it. Paste an address that starts with `wss://`.

Don't have one? [ez2wisp](https://github.com/NightShift-Network/ez2wisp) runs one on your PC, laptop or VPS with one command, and gives you a link that connects this site for you.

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

Open your fork on GitHub and choose **Sync fork**. Your `config.js` change is kept. If you changed other files, GitHub may report a conflict; don't choose to discard your commits unless you have saved a copy of `config.js`.

## Different from the server version

- Search suggestions and password protection are not included, because they need a server.
- `.onion` sites work only if your Wisp server supports them.

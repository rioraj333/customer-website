# Hosting the Sai Boutique website on a VPS

The website is plain files (HTML, CSS, JavaScript, images), so the server only needs **Nginx**. No database, PHP or Node is required. Any small VPS works: 1 CPU and 512 MB–1 GB RAM is plenty.

**You need:**
- a VPS running **Ubuntu 22.04/24.04** or **Debian 12**, with its **IP address** and a user that can run `sudo` (or `root`)
- these 4 files on your computer, in one folder:
  - `saiboutique-site.zip` (the website)
  - `setup-server.sh`
  - `deploy.sh`
  - `nginx-saiboutique.conf`

In the commands below, replace `SERVER-IP` with your server's IP (e.g. `139.59.12.34`) and `root` with your username if it's different.

---

## 1. First-time setup (once)

### a) Open a terminal on your computer, in the folder with the 4 files
- **Windows 10/11:** open the folder in File Explorer, click the address bar, type `powershell` and press Enter.
- **Mac/Linux:** open Terminal and `cd` into the folder.

### b) Upload the files to the server
```bash
scp saiboutique-site.zip setup-server.sh deploy.sh nginx-saiboutique.conf root@SERVER-IP:~/
```
Type `yes` if asked about the fingerprint, then the server password. If you'd rather drag and drop, **WinSCP** (Windows) or **FileZilla** work too, using the SFTP protocol.

### c) Log in to the server
```bash
ssh root@SERVER-IP
```

### d) Install and configure Nginx
```bash
sudo bash setup-server.sh
```
This installs Nginx, creates `/var/www/saiboutique`, turns on the website config and opens the firewall for web traffic. At the end it prints the site address.

### e) Publish the website
```bash
sudo bash deploy.sh saiboutique-site.zip
```

### f) Open the site
Go to **`http://SERVER-IP/`** in a browser. 🎉

> **Page doesn't load?** Most VPS providers have a separate **cloud firewall**: AWS "Security Group", DigitalOcean "Cloud Firewall", Oracle "Security List" and so on. Allow **inbound TCP port 80** (and **443** for later) there.

---

## 2. Updating the site later (new products, prices, photos)

1. On your computer, edit the files in the `sai-boutique` folder:
   - products, prices, WhatsApp number, address, hours: **`js/data.js`**
   - photos: add them to **`images/`** and set the product's `img` in `js/data.js`
   - the store's story: **`about.html`**
2. Make a new zip of the site:
   - **Windows:** select `index.html`, `shop.html`, `product.html`, `about.html`, `contact.html`, `404.html` and the folders `css`, `js`, `images`. Right-click, then **Send to → Compressed (zipped) folder**, and name it `saiboutique-site.zip`.
   - **Mac/Linux:**
     ```bash
     zip -r saiboutique-site.zip index.html shop.html product.html about.html contact.html 404.html css js images
     ```
   - Zipping the whole folder also works. `deploy.sh` finds the site inside and leaves out `deploy/` and `README.md`.
3. Upload and publish:
   ```bash
   scp saiboutique-site.zip root@SERVER-IP:~/
   ssh root@SERVER-IP "sudo bash deploy.sh saiboutique-site.zip"
   ```
Changes show immediately. If a phone still shows old prices, pull down to refresh.

**Undo a bad update:** the previous version is kept, so restore it with:
```bash
sudo rm -rf /var/www/saiboutique && sudo mv /var/www/saiboutique.previous /var/www/saiboutique
```

---

## 3. Adding a domain and HTTPS later

1. **Buy a domain**, e.g. `saiboutique.in`, from GoDaddy, Hostinger, BigRock, Namecheap or similar.
2. In the domain's **DNS settings**, add two **A records** pointing to your server IP:

   | Type | Name/Host | Value |
   |------|-----------|-------|
   | A | `@` | SERVER-IP |
   | A | `www` | SERVER-IP |

   Wait 10 minutes to a few hours for it to take effect. Check by opening `http://yourdomain.in`.
3. On the server, put the domain in the Nginx config:
   ```bash
   sudo nano /etc/nginx/sites-available/saiboutique
   ```
   Change `server_name _;` to `server_name saiboutique.in www.saiboutique.in;`, then save (Ctrl+O, Enter, Ctrl+X) and reload:
   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   ```
4. **Free HTTPS (padlock) with Let's Encrypt:**
   ```bash
   sudo apt install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d saiboutique.in -d www.saiboutique.in
   ```
   Enter an email address and accept the terms. Certbot sets up HTTPS, redirects http to https, and renews the certificate automatically.

---

## 4. Troubleshooting

| Problem | What to check |
|---|---|
| Browser can't connect | Allow ports 80/443 in the provider's cloud firewall. On the server: `sudo ufw status` |
| "Welcome to nginx" page | `setup-server.sh` didn't finish. Run it again |
| "Website coming soon" page | Run `sudo bash deploy.sh saiboutique-site.zip` |
| Is Nginx running? | `sudo systemctl status nginx` (start it with `sudo systemctl start nginx`) |
| Error messages | `sudo tail -50 /var/log/nginx/error.log` |
| Config check | `sudo nginx -t` |

**Where things are on the server:**
- Website files: `/var/www/saiboutique`
- Previous version: `/var/www/saiboutique.previous`
- Nginx config: `/etc/nginx/sites-available/saiboutique`

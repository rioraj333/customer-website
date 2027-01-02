# Hosting Sai Boutique on a VPS

The site has two parts, and both run on one server:
- **the website and admin panel**: plain files served by **Nginx**
- **the shop server**: a small Python program that saves orders, products, stock and photos in a database (SQLite, a single file, so no separate database server is needed)

Any small VPS works: 1 CPU and 1 GB RAM is plenty.

**You need:**
- a VPS running **Ubuntu 22.04/24.04** or **Debian 12**, with its **IP address** and a user that can run `sudo` (or `root`)
- the **hosting kit folder** on your computer: `saiboutique-site.zip`, `setup-server.sh`, `deploy.sh`, `nginx-saiboutique.conf`, `saiboutique.service`, `saiboutique-backup`, `saiboutique-admin`

In the commands below, replace `SERVER-IP` with your server's IP (e.g. `139.59.12.34`) and `root` with your username if it's different.

> ⚠️ **Before the shop owner uses the admin for real, add a domain and HTTPS (section 3).** On plain `http://SERVER-IP` the admin password travels unencrypted. Testing on the IP is fine.

---

## 1. First-time setup (once)

### a) Open a terminal on your computer, in the hosting kit folder
- **Windows 10/11:** open the folder in File Explorer, click the address bar, type `powershell` and press Enter.
- **Mac/Linux:** open Terminal and `cd` into the folder.

### b) Upload the kit to the server
```bash
scp -r ./* root@SERVER-IP:~/saiboutique-kit/
```
Type `yes` if asked about the fingerprint, then the server password. **WinSCP** (Windows) or **FileZilla** (SFTP) also work: upload all 7 files into a folder `saiboutique-kit`.

### c) Log in to the server and go to the kit
```bash
ssh root@SERVER-IP
```
```bash
cd ~/saiboutique-kit
```

### d) Set up the server
```bash
sudo bash setup-server.sh
```
This installs Nginx and Python, creates the shop service, a daily backup and the `saiboutique-admin` command, and opens the firewall for web traffic. It takes 1–3 minutes.

### e) Publish the website and shop
```bash
sudo bash deploy.sh saiboutique-site.zip
```
The first time, the shop is filled with the 12 sample products (5 of each size in stock) so you can try it. Replace them in the admin later.

### f) Create the owner's admin login
```bash
sudo saiboutique-admin create-admin owner
```
Type a password (at least 8 characters) twice. Give the username and password to the shop owner.

### g) Open the site
- Shop: **`http://SERVER-IP/`**
- Admin: **`http://SERVER-IP/admin/`**

> **Page doesn't load?** Most VPS providers have a separate **cloud firewall**: AWS "Security Group", DigitalOcean "Cloud Firewall", Oracle "Security List" and so on. Allow **inbound TCP ports 80 and 443** there.

---

## 2. Updating the site later

**Products, prices, stock, photos, WhatsApp number, address and orders are all managed in the admin**, at `/admin/`. No upload is needed for those (see `ADMIN-GUIDE.md`).

Only design or code changes (page layout, colours, the About text) need a new zip:
1. Zip the whole `sai-boutique` folder as `saiboutique-site.zip`. `deploy.sh` finds the site inside, and never publishes `server/`, `deploy/` or the `.md` notes.
2. Upload and publish:
   ```bash
   scp saiboutique-site.zip root@SERVER-IP:~/saiboutique-kit/
   ```
   ```bash
   ssh root@SERVER-IP "cd ~/saiboutique-kit && sudo bash deploy.sh saiboutique-site.zip"
   ```

An update never touches orders, products, stock or photos. Before each update `deploy.sh` makes a backup, updates the database if needed, restarts the shop and checks that it answers. **If the new version doesn't start, it goes back to the previous one automatically.**

**Undo an update by hand:**
```bash
sudo bash deploy.sh --rollback
```

---

## 3. Domain and HTTPS (needed before real use)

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
   ```
   ```bash
   sudo certbot --nginx -d saiboutique.in -d www.saiboutique.in
   ```
   Enter an email address and accept the terms. Certbot sets up HTTPS, redirects http to https, and renews the certificate automatically.
5. **Lock the admin login to HTTPS:** open the settings file,
   ```bash
   sudo nano /etc/saiboutique.env
   ```
   change `SAI_SECURE_COOKIES=0` to `SAI_SECURE_COOKIES=1`, save, and restart the shop:
   ```bash
   sudo systemctl restart saiboutique
   ```
   After this the admin only works on `https://`.

> Running `setup-server.sh` again later overwrites the Nginx config: if you do, run the `certbot` command again afterwards.

---

## 4. Admin logins

| Task | Command |
|---|---|
| Create a login | `sudo saiboutique-admin create-admin NAME` |
| Forgotten password | `sudo saiboutique-admin reset-password owner` |
| List logins | `sudo saiboutique-admin list-admins` |

After 5 wrong passwords, a login is locked for 15 minutes.

---

## 5. Backups

A backup runs **every night at 02:30** and also before every update. It keeps 14 days, in `/var/backups/saiboutique`:
- `shop-DATE.db`: orders, products, stock, settings, logins
- `photos-DATE.tar.gz`: product photos

Run one now: `sudo saiboutique-backup`

**Copy backups off the server now and then** (if the VPS is lost, so are its backups). From your computer:
```bash
scp -r root@SERVER-IP:/var/backups/saiboutique ./saiboutique-backups
```

**Restore a backup** (replace DATE with the one you want):
```bash
sudo systemctl stop saiboutique
```
```bash
sudo cp /var/backups/saiboutique/shop-DATE.db /var/lib/saiboutique/data/shop.db && sudo chown saiboutique: /var/lib/saiboutique/data/shop.db && sudo rm -f /var/lib/saiboutique/data/shop.db-wal /var/lib/saiboutique/data/shop.db-shm
```
```bash
sudo tar -xzf /var/backups/saiboutique/photos-DATE.tar.gz -C /var/lib/saiboutique
```
```bash
sudo systemctl start saiboutique
```

---

## 6. Troubleshooting

| Problem | What to check |
|---|---|
| Browser can't connect | Allow ports 80/443 in the provider's cloud firewall. On the server: `sudo ufw status` |
| "Welcome to nginx" page | `setup-server.sh` didn't finish. Run it again |
| "Website coming soon" page | Run `sudo bash deploy.sh saiboutique-site.zip` |
| Shop shows but orders fail / admin says "can't reach the server" | `sudo systemctl status saiboutique`, then `sudo journalctl -u saiboutique -n 50` |
| Restart the shop server | `sudo systemctl restart saiboutique` |
| Admin login works on IP but not after HTTPS | Expected if `SAI_SECURE_COOKIES=1`: use the `https://` address |
| Website errors | `sudo tail -50 /var/log/nginx/error.log` |
| Config check | `sudo nginx -t` |

**Where things are on the server:**
- Website and admin pages: `/var/www/saiboutique` (previous version: `/var/www/saiboutique.previous`)
- Shop server code: `/opt/saiboutique/app` (Python packages: `/opt/saiboutique/venv`)
- Database: `/var/lib/saiboutique/data/shop.db`
- Product photos: `/var/lib/saiboutique/uploads`
- Backups: `/var/backups/saiboutique`
- Settings: `/etc/saiboutique.env`
- Nginx config: `/etc/nginx/sites-available/saiboutique`

---

## Sending bills by email

The admin's **Email bill** button sends the bill from an email account of the shop. Add that account's login
to the server settings file once (it stays on the server, never in the code):

1. Get an email login the server can send with. Either:
   - **Gmail (free, about 500 emails a day):** in the shop's Google account, turn on 2-Step Verification, then open
     *Google Account → Security → App passwords* and create one named "Shop". Copy the 16-letter password.
   - **Brevo (free, 300 emails a day, better for a shop's own domain):** sign up, add and verify the sender email,
     then open *SMTP & API* to get the SMTP login and key.
2. Open the settings file:
   ```bash
   sudo nano /etc/saiboutique.env
   ```
   and add these lines (Gmail example; for Brevo use `SMTP_HOST=smtp-relay.brevo.com` and its login and key):
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=yourshop@gmail.com
   SMTP_PASSWORD=abcdefghijklmnop
   ```
   If the "from" address differs from the login (Brevo), add `MAIL_FROM=orders@yourshop.in`.
3. Restart the shop:
   ```bash
   sudo systemctl restart saiboutique
   ```
4. In the admin, **Settings** shows "Bills by email: ready ✓". Send a test bill to your own email from any order.

Customers' replies go to the shop email set in admin **Settings**.

---

## 4. Admin logins

| Task | Command |
|---|---|
| Create a login | `sudo saiboutique-admin create-admin NAME` |
| Forgotten password | `sudo saiboutique-admin reset-password owner` |
| List logins | `sudo saiboutique-admin list-admins` |

After 5 wrong passwords, a login is locked for 15 minutes.

---

## 5. Backups

A backup runs **every night at 02:30** and also before every update. It keeps 14 days, in `/var/backups/saiboutique`:
- `shop-DATE.db`: orders, products, stock, settings, logins
- `photos-DATE.tar.gz`: product photos

Run one now: `sudo saiboutique-backup`

**Copy backups off the server now and then** (if the VPS is lost, so are its backups). From your computer:
```bash
scp -r root@SERVER-IP:/var/backups/saiboutique ./saiboutique-backups
```

**Restore a backup** (replace DATE with the one you want):
```bash
sudo systemctl stop saiboutique
```
```bash
sudo cp /var/backups/saiboutique/shop-DATE.db /var/lib/saiboutique/data/shop.db && sudo chown saiboutique: /var/lib/saiboutique/data/shop.db && sudo rm -f /var/lib/saiboutique/data/shop.db-wal /var/lib/saiboutique/data/shop.db-shm
```
```bash
sudo tar -xzf /var/backups/saiboutique/photos-DATE.tar.gz -C /var/lib/saiboutique
```
```bash
sudo systemctl start saiboutique
```

---

## 6. Troubleshooting

| Problem | What to check |
|---|---|
| Browser can't connect | Allow ports 80/443 in the provider's cloud firewall. On the server: `sudo ufw status` |
| "Welcome to nginx" page | `setup-server.sh` didn't finish. Run it again |
| "Website coming soon" page | Run `sudo bash deploy.sh saiboutique-site.zip` |
| Shop shows but orders fail / admin says "can't reach the server" | `sudo systemctl status saiboutique`, then `sudo journalctl -u saiboutique -n 50` |
| Restart the shop server | `sudo systemctl restart saiboutique` |
| Admin login works on IP but not after HTTPS | Expected if `GIFT_SECURE_COOKIES=1`: use the `https://` address |
| Website errors | `sudo tail -50 /var/log/nginx/error.log` |
| Config check | `sudo nginx -t` |

**Where things are on the server:**
- Website and admin pages: `/var/www/saiboutique` (previous version: `/var/www/saiboutique.previous`)
- Shop server code: `/opt/saiboutique/app` (Python packages: `/opt/saiboutique/venv`)
- Database: `/var/lib/saiboutique/data/shop.db`
- Product photos: `/var/lib/saiboutique/uploads`
- Backups: `/var/backups/saiboutique`
- Settings: `/etc/saiboutique.env`
- Nginx config: `/etc/nginx/sites-available/saiboutique`

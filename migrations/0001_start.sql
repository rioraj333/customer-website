CREATE TABLE types (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, beds TEXT NOT NULL, rate INTEGER NOT NULL,
  units INTEGER NOT NULL DEFAULT 1, sleeps INTEGER, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE bookings (
  id INTEGER PRIMARY KEY, ref TEXT NOT NULL UNIQUE, type_id INTEGER NOT NULL REFERENCES types(id),
  qty INTEGER NOT NULL, checkin TEXT NOT NULL, checkout TEXT NOT NULL, guests INTEGER NOT NULL,
  name TEXT NOT NULL, phone TEXT NOT NULL, arrival TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
  total INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('new','confirmed','cancelled','blocked')),
  source TEXT NOT NULL, created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX bookings_dates ON bookings(type_id, checkin, checkout);
CREATE TABLE hits (k TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX hits_k ON hits(k, at);
-- Starting list from a travel site. Units are set to 1 until the hotel enters real numbers in the admin page.
INSERT INTO types (name, beds, rate) VALUES
 ('Deluxe Suite','KK',2429), ('Deluxe Family Suite','KD',2242), ('Two-Bedroom House','D',2616),
 ('Triple Room','Q',1495), ('Budget Triple Room','Q',1308);

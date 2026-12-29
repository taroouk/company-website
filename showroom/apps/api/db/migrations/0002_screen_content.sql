-- What each showroom screen displays, edited by the admin per screen.
ALTER TABLE devices ADD COLUMN content jsonb NOT NULL DEFAULT
  '{"sections": ["cars", "finance", "reception", "offers"],
    "welcomeAr": "", "welcomeEn": "", "tickerAr": "", "tickerEn": ""}';

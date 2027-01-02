-- Menghubungkan gambar di public/images ke varian yang belum punya gambar.
-- Gambar yang sudah di-upload lewat admin tidak ditimpa.
UPDATE material_variants mv
   SET image_url = x.url, updated_at = now()
  FROM (VALUES
  ('CHARM-BINTANG', '/images/materials/charm/bintang.png'),
  ('CHARM-LOVE', '/images/materials/charm/love.png'),
  ('CHARM-LOVE-CIRCLE', '/images/materials/charm/love%20circle.png'),
  ('CHARM-PITA-BESAR', '/images/materials/charm/pita%20besar.png'),
  ('CHARM-PITA-KECIL', '/images/materials/charm/pita%20kecil.png'),
  ('MC-BINTANG-HIJAU', '/images/materials/manik-centre/Bintang%20hijau.png'),
  ('MC-CAT-EYE-BIRU', '/images/materials/manik-centre/Cat%20eye%20biru.png'),
  ('MC-CAT-EYE-HITAM', '/images/materials/manik-centre/Cat%20eye%20hitam.png'),
  ('MC-CAT-EYE-PINK', '/images/materials/manik-centre/Cat%20eye%20pink.png'),
  ('MC-CAT-EYE-PUTIH', '/images/materials/manik-centre/Cat%20eye%20putih.png'),
  ('MC-CAT-EYE-UNGU', '/images/materials/manik-centre/Cat%20eye%20ungu.png'),
  ('MC-KELOPAK-BIRU', '/images/materials/manik-centre/kelopak%20bunga%20biru.png'),
  ('MC-KELOPAK-HIJAU', '/images/materials/manik-centre/Kelopak%20Hijau.png'),
  ('MC-KELOPAK-KUNING', '/images/materials/manik-centre/Kelopak%20kuning.png'),
  ('MC-KELOPAK-PINK', '/images/materials/manik-centre/Kelopak%20pink.png'),
  ('MC-KUPU-KUNING', '/images/materials/manik-centre/Kupu%20kupu%20kuning.png'),
  ('MC-KUPU-MERAH', '/images/materials/manik-centre/Kupu%20kupu%20mwrah.png'),
  ('MC-LOVE', '/images/materials/manik-centre/Love.png'),
  ('NPC-HEWAN-LAUT', '/images/materials/manik-npc/hewan%20laut.png'),
  ('NPC-HEWAN-LAUT-1', '/images/materials/manik-npc/hewan%20laut(1).png'),
  ('NPC-HEWAN-LAUT-2', '/images/materials/manik-npc/hewan%20laut(2).png'),
  ('NPC-HEWAN-LAUT-3', '/images/materials/manik-npc/hewan%20laut(3).png'),
  ('NPC-HEWAN-LAUT-4', '/images/materials/manik-npc/hewan%20laut(4).png'),
  ('NPC-KELOPAK-KECIL', '/images/materials/manik-npc/kelopak%20kecil.png'),
  ('NPC-KELOPAK-KECIL-1', '/images/materials/manik-npc/kelopak%20kecil(1).png'),
  ('NPC-KUPU-KUNING', '/images/materials/manik-npc/Copy%20of%20Kupu%20kupu%20kuning.png'),
  ('NPC-KUPU-MERAH', '/images/materials/manik-npc/Copy%20of%20Kupu%20kupu%20mwrah.png'),
  ('NPC-PEARL-SUNFLOWER', '/images/materials/manik-npc/pearl%20sunflower.png'),
  ('NPC2-CAT-EYE-BIRU', '/images/materials/manik-npc-2/pearl%20cat%20eye%20biru.png'),
  ('NPC2-CAT-EYE-KUNING', '/images/materials/manik-npc-2/pearl%20cat%20eye%20kuning.png'),
  ('NPC2-PEARL', '/images/materials/manik-npc-2/pearl_.png'),
  ('NPC2-PEARL-NIKEL', '/images/materials/manik-npc-2/pearl%20nikel.png')
  ) AS x(code, url)
 WHERE mv.code = x.code AND mv.image_url IS NULL;

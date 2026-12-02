-- Test helpers, loaded by db/uji.js before every test file. They live in
-- pg_temp, so they disappear with the session and never touch the schema.

-- Fails the test file when the condition is not TRUE.
CREATE FUNCTION pg_temp.cek(kondisi boolean, pesan text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF kondisi IS NOT TRUE THEN
    RAISE EXCEPTION 'GAGAL: %', pesan;
  END IF;
END $$;

-- Runs a statement that must be rejected. Deferred constraints are forced to
-- run inside the same sub-block, so a deferred trigger counts as a rejection.
-- The error message must match the ILIKE pattern.
CREATE FUNCTION pg_temp.harus_gagal(perintah text, pola text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  pesan text;
BEGIN
  BEGIN
    EXECUTE perintah;
    SET CONSTRAINTS ALL IMMEDIATE;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS pesan = MESSAGE_TEXT;
    SET CONSTRAINTS ALL DEFERRED;
    IF pesan NOT ILIKE pola THEN
      RAISE EXCEPTION 'GAGAL: pesan "%" tidak cocok dengan pola %', pesan, pola;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'GAGAL: tidak ditolak: %', perintah;
END $$;

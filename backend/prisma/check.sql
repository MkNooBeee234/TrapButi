\set ON_ERROR_STOP on
BEGIN;
CREATE ROLE trapbuti_test_reader NOLOGIN;
GRANT SELECT ON traders TO trapbuti_test_reader;
DO $$
DECLARE a uuid; b uuid; d uuid; t uuid; other_t uuid; s uuid; l uuid;
BEGIN
  INSERT INTO designers ("fullName",email,whatsapp,"passwordHash")
  VALUES ('Alice','a@example.invalid','+911234567890','dummy') RETURNING id INTO a;
  INSERT INTO designers ("fullName",email,whatsapp,"passwordHash")
  VALUES ('Bob','b@example.invalid','+911234567891','dummy') RETURNING id INTO b;
  INSERT INTO traders ("designerId",number,"shopName") VALUES (a,'+911234567892','Shop') RETURNING id INTO t;
  INSERT INTO traders ("designerId",number,"shopName") VALUES (b,'+911234567892','Shop') RETURNING id INTO other_t;
  BEGIN
    INSERT INTO traders ("designerId",number,"shopName") VALUES (a,'+911234567892','Another');
    RAISE EXCEPTION 'Duplicate trader accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  INSERT INTO designs ("designerId",code) VALUES (a,'D001') RETURNING id INTO d;
  INSERT INTO designs ("designerId",code) VALUES (b,'D001');
  BEGIN
    INSERT INTO shares ("designerId","designId","traderId",method,"designCode","traderNumber","shopName")
    VALUES (a,d,other_t,'LINK','D001','+911234567892','Shop');
    RAISE EXCEPTION 'Cross-owner share accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  INSERT INTO shares ("designerId","designId","traderId",method,"designCode","traderNumber","shopName")
    VALUES (a,d,t,'LINK','D001','+911234567892','Shop') RETURNING id INTO s;
  INSERT INTO tracking_records ("designerId","shareId") VALUES (a,s);
  INSERT INTO design_images ("designerId","designId","objectKey","thumbnailKey",bytes,"mimeType")
    VALUES (a,d,'original','thumb',100,'image/png');
  INSERT INTO shared_images ("designerId","shareId","objectKey",bytes) VALUES (a,s,'copy',499999900);
  BEGIN
    UPDATE shared_images SET bytes=bytes+1 WHERE "shareId"=s;
    RAISE EXCEPTION 'Over quota';
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO share_links ("designerId","shareId","tokenHash","passwordHash") VALUES (a,s,'dummy','dummy') RETURNING id INTO l;
  UPDATE share_links SET "createdAt"=now()-interval '25 hours',"expiresAt"=now()-interval '1 hour' WHERE id=l;
  BEGIN
    INSERT INTO download_logs ("designerId","linkId") VALUES (a,l);
    RAISE EXCEPTION 'Expired link accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  UPDATE share_links SET "createdAt"=now(),"expiresAt"=now()+interval '24 hours' WHERE id=l;
  INSERT INTO download_logs ("designerId","linkId") SELECT a,l FROM generate_series(1,3);
  BEGIN
    INSERT INTO download_logs ("designerId","linkId") VALUES (a,l);
    RAISE EXCEPTION 'Fourth download accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  DELETE FROM design_images WHERE "designId"=d;
  UPDATE designs SET "deletedAt"=now() WHERE id=d;
  UPDATE traders SET "archivedAt"=now() WHERE id=t;
  ASSERT EXISTS(SELECT FROM tracking_records WHERE "shareId"=s);
  ASSERT EXISTS(SELECT FROM storage_usage WHERE "designerId"=a AND "originalBytes"=0 AND "sharedBytes"=499999900);
  PERFORM set_config('app.designer_id',a::text,true);
  SET LOCAL ROLE trapbuti_test_reader;
  ASSERT (SELECT count(*) FROM traders)=1;
  ASSERT EXISTS(SELECT FROM traders WHERE id=t);
  RESET ROLE;
  DELETE FROM designers WHERE id=a;
  ASSERT NOT EXISTS(SELECT FROM tracking_records WHERE "shareId"=s);
END $$;
ROLLBACK;

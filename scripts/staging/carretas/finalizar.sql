\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('qa.carretas_lote', :'lote', true);
DO $$
DECLARE
  alvo record;
  lote text := current_setting('qa.carretas_lote');
  ator uuid;
  contexto uuid;
  checklist_qa uuid;
  ret jsonb;
  respostas jsonb;
  payload jsonb;
  hash text;
  os integer;
BEGIN
  IF (SELECT max(version) FROM supabase_migrations.schema_migrations) <> '060' OR
      EXISTS (SELECT FROM auth.users WHERE email NOT LIKE '%@example.invalid') THEN
    RAISE EXCEPTION 'Destino com fixtures esperado';
  END IF;
  SELECT u.id INTO STRICT ator FROM auth.users u WHERE u.email='qa-fluxo-coordenador@example.invalid';
  SELECT c.id INTO STRICT contexto FROM public.checklist_contextos c WHERE c.codigo='rotina';
  FOR alvo IN SELECT v.id,v.placa,v.tipo,p.id AS perfil,t.versao_atual_id AS versao
    FROM public.veiculos v JOIN public.checklist_perfis p ON p.id=v.checklist_perfil_id
    JOIN public.checklist_templates t ON t.id=p.template_id
    WHERE v.placa IN ('QA26C01','QA26C02','QA26P04','QA26G02','QA26F03')
    AND (lote NOT LIKE 'impressao%' OR v.placa='QA26P04')
    ORDER BY v.placa
  LOOP
    checklist_qa := md5('qa-carretas:'||lote||':'||alvo.placa)::uuid;
    hash := repeat(md5(checklist_qa::text),2);
    WITH itens AS (
      SELECT i.id,i.nome,d.defeito_id
      FROM public.checklist_items i
      JOIN public.checklist_categorias c ON c.id=i.categoria_id
      LEFT JOIN LATERAL (SELECT l.defeito_id FROM public.checklist_item_defeitos l
          JOIN public.manutencao_defeitos df ON df.id=l.defeito_id AND df.ativo
          WHERE l.item_id=i.id AND l.ativo ORDER BY l.padrao DESC,l.ordem,l.id LIMIT 1) d ON true
      WHERE i.ativo AND c.ativo AND c.template_version_id=alvo.versao
        AND (lote NOT LIKE 'impressao%' OR i.nome IN ('Assoalho','Mangueiras','Lonas de Freio'))
        AND (lote<>'matriz' OR d.defeito_id IS NOT NULL OR alvo.placa IN ('QA26G02','QA26F03'))
        AND (alvo.placa NOT IN ('QA26G02','QA26F03') OR
          i.nome NOT IN ('Documentos','Licenças / Autorizações','CTF','CRLV','CNH'))
    )
    SELECT jsonb_agg(jsonb_build_object('item_id',itens.id,'resposta','nao_ok',
      'observacao','Reprovação fictícia na homologação',
      'defeito_ids',CASE WHEN defeito_id IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(defeito_id) END,
      'pneus',CASE WHEN nome='Pneus' AND defeito_id IS NOT NULL THEN jsonb_build_array(jsonb_build_object(
          'defeito_id',defeito_id,'lado','E','eixo',1,'posicao','externo','ordem',1)) ELSE '[]'::jsonb END)
      ORDER BY itens.id) INTO respostas FROM itens;
    payload := jsonb_build_object('checklist',jsonb_build_object('id',checklist_qa,'veiculo_id',alvo.id,
      'motorista_id','f4100000-0000-4000-8000-000000000100','checklist_perfil_id',alvo.perfil,
      'template_version_id',alvo.versao,'contexto_id',contexto,'tipo','operacional',
      'km',CASE WHEN alvo.tipo<>'carreta' THEN 20001 END),'respostas',respostas);
    BEGIN
      SELECT to_jsonb(r) INTO ret FROM public.persistir_finalizacao_checklist(ator,hash,payload) r;
      PERFORM public.persistir_finalizacao_checklist(ator,hash,payload);
      SELECT count(*) INTO os FROM public.ordens_trabalho o WHERE o.checklist_id=checklist_qa;
      IF alvo.placa IN ('QA26G02','QA26F03') THEN RAISE EXCEPTION 'Falha esperada de roteamento não ocorreu'; END IF;
      IF os <> jsonb_array_length(respostas) THEN RAISE EXCEPTION '% % respostas e % OS',alvo.placa,jsonb_array_length(respostas),os; END IF;
      RAISE NOTICE '% | % NOK | % OS independentes | replay OK', alvo.placa,jsonb_array_length(respostas),os;
    EXCEPTION WHEN SQLSTATE '22023' OR check_violation OR raise_exception THEN
      IF alvo.placa NOT IN ('QA26G02','QA26F03') OR
        (SQLERRM NOT ILIKE '%defeito%' AND SQLERRM NOT ILIKE '%roteamento%') THEN RAISE; END IF;
      IF EXISTS(SELECT FROM public.checklists cl WHERE cl.id=checklist_qa)
        OR EXISTS (SELECT FROM public.ordens_trabalho o WHERE o.checklist_id=checklist_qa) THEN
        RAISE EXCEPTION 'Efeito residual em %',alvo.placa;
      END IF;
      RAISE NOTICE '% | % NOK | 0 OS | rollback | % [%]', alvo.placa,jsonb_array_length(respostas),SQLERRM,SQLSTATE;
    END;
  END LOOP;
END $$;
COMMIT;

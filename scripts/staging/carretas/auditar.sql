\set ON_ERROR_STOP on
\if :{?lote_impressao}
\else
\set lote_impressao impressao
\endif
BEGIN READ ONLY;

SELECT v.placa, coalesce(m.codigo,'sem roteamento') AS modulo,
    count(o.id) FILTER (WHERE c.id=md5('qa-carretas:matriz:'||v.placa)::uuid) AS recebidas,
    count(o.id) FILTER (WHERE c.id=md5('qa-carretas:matriz:'||v.placa)::uuid AND o.status='concluida') AS concluidas,
    count(o.id) FILTER (WHERE c.id=md5('qa-carretas:'||:'lote_impressao'||':'||v.placa)::uuid) AS amostra_impressao
FROM public.veiculos v
LEFT JOIN public.ordens_trabalho o ON o.veiculo_id=v.id
LEFT JOIN public.checklists c ON c.id=o.checklist_id
LEFT JOIN public.modulos m ON m.id=o.modulo_id
WHERE v.placa IN ('QA26C01','QA26C02','QA26P04','QA26G02','QA26F03')
GROUP BY v.placa,m.codigo ORDER BY 1,2;

WITH ordens AS (
    SELECT o.*,v.placa FROM public.ordens_trabalho o
    JOIN public.veiculos v ON v.id=o.veiculo_id
    WHERE v.placa IN ('QA26C01','QA26C02','QA26P04','QA26G02','QA26F03')
), eventos AS (
    SELECT o.id,
        (SELECT count(*) FROM public.ordem_trabalho_historico h
         WHERE h.ordem_id=o.id AND h.metadata->>'tipo'='tratativa') AS tratativas_hist,
        (SELECT count(*) FROM public.eventos_vida ev
         WHERE ev.origem_tipo='ordem_servico' AND ev.origem_id=o.id AND ev.metadata->>'tipo'='tratativa') AS tratativas_vida,
        (SELECT count(*) FROM public.ordem_trabalho_historico h
         JOIN public.eventos_vida ev ON ev.origem_tipo='ordem_servico' AND ev.origem_id=h.ordem_id
           AND ev.usuario_id=h.usuario_id AND ev.data_evento=h.criado_em
           AND ev.metadata->>'status_novo'=h.metadata->>'status_novo'
         WHERE h.ordem_id=o.id AND h.metadata->>'tipo'='tratativa'
           AND h.status_novo IN ('em_execucao','resolvida','concluida')) AS correspondentes,
        (SELECT count(*) FROM public.eventos_vida ev
         JOIN public.eventos_vida_anexos an ON an.evento_id=ev.id
         JOIN storage.objects obj ON obj.bucket_id='os-evidencias' AND obj.name=an.storage_path
         WHERE ev.origem_tipo='ordem_servico' AND ev.origem_id=o.id AND ev.metadata->>'status_novo'='resolvida'
           AND an.storage_path=o.resolucao_evidencia_path AND ev.usuario_id=o.resolvida_por
           AND ev.data_evento=o.resolvida_em) AS evidencias
    FROM ordens o
)
SELECT v.placa,count(o.id) AS os, sum(eventos.tratativas_hist) AS hist, sum(eventos.tratativas_vida) AS vida,
    count(*) FILTER (WHERE o.id IS NOT NULL AND (
        o.concluida_por IS NULL OR o.data_conclusao IS NULL OR eventos.correspondentes<>3
        OR eventos.tratativas_hist<>3 OR eventos.tratativas_vida<>3 OR eventos.evidencias<>1
    )) AS divergencias,
    (
      SELECT count(*) FROM (
        SELECT a.checklist_id,a.item_id FROM ordens a WHERE a.placa=v.placa
        GROUP BY a.checklist_id,a.item_id HAVING count(*)>1
      ) d
    ) AS duplicidade
FROM public.veiculos v LEFT JOIN ordens o ON o.veiculo_id=v.id LEFT JOIN eventos ON eventos.id=o.id
WHERE v.placa IN ('QA26C01','QA26C02','QA26P04','QA26G02','QA26F03')
GROUP BY v.placa ORDER BY 1;

SELECT o.numero, i.nome AS item, o.titulo, o.prioridade,
       h.criado_em AT TIME ZONE 'America/Sao_Paulo' AS prioridade_brasilia, u.nome AS ator_ficticio
FROM public.ordens_trabalho o
JOIN public.checklist_items i ON i.id=o.item_id
LEFT JOIN public.ordem_trabalho_historico h ON h.ordem_id=o.id AND h.metadata->>'tipo'='prioridade'
LEFT JOIN public.usuarios_perfis u ON u.user_id=h.usuario_id
WHERE o.checklist_id=md5('qa-carretas:'||:'lote_impressao'||':QA26P04')::uuid
ORDER BY array_position(ARRAY['critica','alta','media','baixa'],o.prioridade), o.numero;

ROLLBACK;

\set ON_ERROR_STOP on

-- psql -v conta=qa-fluxo-...@example.invalid -v setor=<código do setor>
BEGIN READ ONLY;
SELECT set_config('test.setor_id', s.id::text, true),
       set_config('request.jwt.claim.sub', u.id::text, true)
FROM auth.users u
CROSS JOIN public.setores s
WHERE (u.email, s.codigo) IN (
    ('qa-fluxo-manutencao@example.invalid', 'manutencao_cavalos'),
    ('qa-fluxo-borracharia@example.invalid', 'borracharia')
) AND u.email = :'conta' AND s.codigo = :'setor';
SET LOCAL ROLE authenticated;

DO $$
DECLARE
    v_setor uuid := current_setting('test.setor_id')::uuid;
    v_proprios integer;
    v_outros integer;
BEGIN
    SELECT count(*) FILTER (WHERE setor_id = v_setor),
           count(*) FILTER (WHERE setor_id <> v_setor)
    INTO v_proprios, v_outros
    FROM public.eventos_vida
    WHERE origem_tipo = 'ordem_servico';

    IF v_proprios = 0 THEN RAISE EXCEPTION 'Pré-condição: gere OS fictícias dos dois setores.'; END IF;
    IF v_outros <> 0 THEN
        RAISE EXCEPTION 'Registro de Vida retornou % eventos de OS de outro setor para o gestor.', v_outros;
    END IF;
END
$$;
ROLLBACK;

\set ON_ERROR_STOP on
BEGIN;
INSERT INTO public.usuario_setores (user_id,setor_id,ativo)
SELECT u.id,s.id,true
FROM auth.users u CROSS JOIN public.setores s
WHERE u.email = 'qa-fluxo-manutencao@example.invalid' AND s.codigo = 'gestao' AND s.ativo
ON CONFLICT (user_id,setor_id) DO UPDATE SET ativo=true;

SELECT set_config('request.jwt.claim.sub',id::text,true)
FROM auth.users WHERE email = 'qa-fluxo-manutencao@example.invalid';
SET LOCAL ROLE authenticated;
DO $$
DECLARE
    setores integer;
BEGIN
    IF NOT public.usuario_tem_visao_transversal_os() THEN
        RAISE EXCEPTION 'Gestor do setor Gestão deve ter visão transversal.';
    END IF;
    SELECT count(DISTINCT e.setor_id) INTO setores
    FROM public.eventos_vida e JOIN public.veiculos v ON v.id=e.veiculo_id
    WHERE v.placa='HML-CAV-001' AND e.origem_tipo='ordem_servico';
    IF setores < 2 THEN RAISE EXCEPTION 'Visão consolidada por placa deve conter mais de um setor.'; END IF;
END
$$;
ROLLBACK;

\set ON_ERROR_STOP on
BEGIN;

DO $$
BEGIN
    IF (SELECT max(version) FROM supabase_migrations.schema_migrations) <> '062'
       OR EXISTS (SELECT FROM auth.users WHERE email NOT LIKE '%@example.invalid') THEN
        RAISE EXCEPTION 'Use o banco descartável 062 com contas fictícias';
    END IF;
END
$$;

UPDATE public.usuarios_perfis p
SET perfil='gestor',ativo=true,nome='QA Oficina de Leves'
FROM auth.users u WHERE u.id=p.user_id AND u.email='qa-demo-leves@example.invalid';

INSERT INTO public.usuario_setores(user_id,setor_id,principal,ativo)
SELECT u.id,s.id,true,true FROM auth.users u CROSS JOIN public.setores s
WHERE u.email='qa-demo-leves@example.invalid' AND s.codigo='manutencao_leves'
ON CONFLICT (user_id,setor_id) DO UPDATE SET ativo=true;

INSERT INTO public.usuario_modulos(user_id,modulo_id,pode_visualizar,pode_editar,ativo)
SELECT u.id,m.id,true,true,true FROM auth.users u CROSS JOIN public.modulos m
WHERE u.email='qa-demo-leves@example.invalid' AND m.codigo='manutencao_leves'
ON CONFLICT (user_id,modulo_id) DO UPDATE SET pode_visualizar=true,pode_editar=true,ativo=true;

INSERT INTO public.usuario_modulos(user_id,modulo_id,pode_visualizar,ativo)
SELECT u.id,m.id,true,true FROM auth.users u CROSS JOIN public.modulos m
WHERE (u.email LIKE 'qa-carretas-%@example.invalid' OR u.email LIKE 'qa-fluxo-%@example.invalid'
    OR u.email='qa-demo-leves@example.invalid') AND m.codigo='registro_vida'
ON CONFLICT (user_id,modulo_id) DO UPDATE SET pode_visualizar=true,ativo=true;

-- Apenas os dados de cadastro dos cinco ativos. Empresa, unidade, motorista
-- e histórico de teste pertencem ao ambiente descartável.
WITH origem(placa,perfil,modelo,ano,km) AS (
    VALUES ('SRT-2F12','cavalo','VOLVO/FH 540 6X4T',2024,118080),
           ('SRV-3C01','cavalo','VOLVO/FH 540 6X4T',2024,138418),
           ('BRQ-2C51','carreta_p4','CARRETA VANDERLEIA — VANDERLEIA — ano 2021/2021',2021,NULL),
           ('LMT-2I16','veiculo_leve_gol','VW/GOL 1.OL MC4',2019,NULL),
           ('RJK-2D39','veiculo_leve_fiorino','FIAT/FIORINO ENRURANCE',2020,NULL)
)
INSERT INTO public.veiculos(placa,empresa_id,unidade_id,tipo,status,modelo,ano,km_atual,checklist_perfil_id,checklist_base_concluido)
SELECT o.placa,base.empresa_id,base.unidade_id,base.tipo,'ativo',o.modelo,o.ano,o.km,p.id,true
FROM origem o JOIN public.checklist_perfis p ON p.codigo=o.perfil
JOIN LATERAL (SELECT v.empresa_id,v.unidade_id,v.tipo FROM public.veiculos v
    WHERE v.checklist_perfil_id=p.id ORDER BY v.criado_em LIMIT 1) base ON true
ON CONFLICT (placa) DO NOTHING;

COMMIT;

\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
  IF (SELECT max(version) FROM supabase_migrations.schema_migrations) <> '060' OR
      EXISTS (SELECT FROM auth.users WHERE email NOT LIKE '%@example.invalid') THEN
    RAISE EXCEPTION 'Destino com fixtures esperado';
  END IF;
END $$;

CREATE TEMP TABLE equipes (papel text, modulo text, aprovar boolean);
INSERT INTO equipes VALUES
  ('gestor','manutencao_carretas',true), ('oficina','manutencao_carretas',false),
  ('frota','frota',false), ('lavagem','lavagem',false), ('rastreamento','rastreamento',false);

UPDATE public.usuarios_perfis p
SET perfil='gestor', ativo=true, nome='QA '||e.papel
FROM auth.users u JOIN equipes e ON u.email='qa-carretas-'||e.papel||'@example.invalid'
WHERE p.user_id=u.id;

INSERT INTO public.usuario_setores(user_id,setor_id,principal,ativo)
SELECT u.id,m.setor_id,true,true
FROM auth.users u JOIN equipes e ON u.email='qa-carretas-'||e.papel||'@example.invalid'
JOIN public.modulos m ON m.codigo=e.modulo
ON CONFLICT (user_id,setor_id) DO UPDATE SET principal=true,ativo=true;

INSERT INTO public.usuario_modulos(user_id,modulo_id,pode_visualizar,pode_editar,pode_aprovar,ativo)
SELECT u.id,m.id,true,NOT e.aprovar,e.aprovar,true
FROM auth.users u JOIN equipes e ON u.email='qa-carretas-'||e.papel||'@example.invalid'
JOIN public.modulos m ON m.codigo=e.modulo
ON CONFLICT (user_id,modulo_id) DO UPDATE
SET pode_visualizar=true,pode_editar=excluded.pode_editar,pode_aprovar=excluded.pode_aprovar,ativo=true;

INSERT INTO public.veiculos(placa,codigo_frota,empresa_id,unidade_id,tipo,status,km_atual,checklist_perfil_id)
SELECT fixtures.placa,fixtures.placa,fonte.empresa_id,fonte.unidade_id,fonte.tipo,'ativo',
    CASE WHEN fonte.tipo<>'carreta' THEN 20000 END, p.id
FROM (VALUES ('QA26C01','cavalo'),('QA26C02','cavalo'),('QA26P04','carreta_p4'),
    ('QA26G02','veiculo_leve_gol'),('QA26F03','veiculo_leve_fiorino')) fixtures(placa,perfil)
JOIN public.checklist_perfis p ON p.codigo=fixtures.perfil
JOIN LATERAL (SELECT empresa_id,unidade_id,tipo FROM public.veiculos v
    WHERE v.checklist_perfil_id=p.id ORDER BY id LIMIT 1) fonte ON true
ON CONFLICT (placa) DO NOTHING;

INSERT INTO public.usuario_checklist_perfis(user_id,checklist_perfil_id,ativo)
SELECT u.id,p.id,true FROM auth.users u CROSS JOIN public.checklist_perfis p
WHERE u.email='qa-fluxo-coordenador@example.invalid' AND p.ativo
ON CONFLICT (user_id,checklist_perfil_id) DO UPDATE SET ativo=true;
COMMIT;

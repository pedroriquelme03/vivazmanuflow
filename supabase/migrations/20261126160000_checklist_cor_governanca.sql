-- Checklist rosa para quem é da Governança.
-- A cor vem do setor da pessoa no Checklist (gov_usuario_setores): quem está no setor
-- Governança vê o Checklist rosa; os outros continuam no verde.
-- Fabiana é administradora (vê todos os setores) e não tinha setor marcado: aqui ela
-- fica ligada à Governança. Para administrador isso só muda a cor, não o acesso.
-- Pode rodar de novo.

INSERT INTO public.gov_usuario_setores (usuario_id, setor_id)
SELECT u.id, s.id
FROM public.usuarios u
JOIN public.gov_setores s ON s.nome ILIKE 'governan%a'
WHERE lower(u.email) = 'hospedagem@vivazcataratas.com.br'
  AND NOT EXISTS (
    SELECT 1 FROM public.gov_usuario_setores us
    WHERE us.usuario_id = u.id AND us.setor_id = s.id
  );

-- Confere: quem vai ver o Checklist rosa.
SELECT u.nome, u.email, s.nome AS setor
FROM public.gov_usuario_setores us
JOIN public.usuarios u ON u.id = us.usuario_id
JOIN public.gov_setores s ON s.id = us.setor_id
WHERE s.nome ILIKE 'governan%a'
ORDER BY u.nome;

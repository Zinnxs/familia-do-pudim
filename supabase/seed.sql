-- Família do Pudim — Authentic Initial Seed (Cardápio, Frete & Campanha Natal 2026)

insert into public.store_settings (
  store_name, legal_name, cnpj, ie, address, phone, whatsapp, instagram_handle, instagram_url, min_order_value, pix_key, pix_receiver_name
) values (
  'Família do Pudim',
  'Familia do Pudim',
  '44.182.085/0001-41',
  '12980256',
  'Rua São Sebastião, 121 - loja - Monte Castelo, Volta Redonda - RJ, 27253-160',
  '(24) 98119-6699',
  '5524981196699',
  '@familia_dopudim',
  'https://www.instagram.com/familia_dopudim/',
  20.00,
  '44.182.085/0001-41',
  'Familia do Pudim'
)
on conflict do nothing;

insert into public.categories (name, slug, sort_order, active) values
  ('Pudins', 'pudins', 1, true),
  ('Coxinha de Morango', 'coxinha-de-morango', 2, true),
  ('Cookie''s', 'cookies', 3, true),
  ('Copo da Felicidade com Pudim', 'copo-da-felicidade-com-pudim', 4, true),
  ('Copos da Felicidade', 'copos-da-felicidade', 5, true),
  ('Bombom no Pote', 'bombom-no-pote', 6, true),
  ('Bolo no Pote', 'bolo-no-pote', 7, true),
  ('Tortinha', 'tortinha', 8, true),
  ('Bolo Caseiro', 'bolo-caseiro', 9, true),
  ('Coxinhas Salgadas Recheadas', 'coxinhas-salgadas-recheadas', 10, true),
  ('Brownie Recheado', 'brownie-recheado', 11, true),
  ('Geladão Gourmet', 'geladao-gourmet', 12, true),
  ('Bebidas', 'bebidas', 13, true)
on conflict (slug) do nothing;

-- Products sourced from Família do Pudim MenuDino & Consumer PDV photos
insert into public.products (
  category_id, pdv_code, name, description, unit, cost_price, sale_price, is_active, show_in_pdv, show_online, allow_scheduling, ncm, cfop, csosn, sort_order
)
select c.id, v.pdv_code, v.name, v.description, 'UN', v.cost_price, v.sale_price, v.is_active, true, true, v.allow_scheduling, v.ncm, '5102', '102', v.sort_order
from (values
  ('pudins', '157', 'Pudim Individual Tradicional', 'Nosso clássico pudim de leite condensado lisinho com calda artesanal de caramelo (120g).', 4.00, 13.90, true, false, '19059090', 1),
  ('pudins', '196', 'Pudim Individual de Café', 'Pudim cremoso com toque suave de café especial e calda caramelizada.', 4.50, 14.90, true, false, '19059090', 2),
  ('pudins', '158', 'Pudim Individual Chocolate Branco com Calda de Morango Artesanal', 'Pudim de chocolate branco nobre coberto com redução artesanal de morangos frescos.', 6.20, 17.90, true, false, '19059090', 3),
  ('pudins', '111', 'Pudim Tradicional 500g', 'Tamanho família ideal para compartilhar na sobremesa.', 14.50, 42.90, true, true, '19059090', 4),
  ('pudins', '116', 'Pudim Tradicional 1kg', 'Nosso clássico pudim de 1kg para festas, ceias e encomendas especiais.', 27.50, 67.90, true, true, '19059090', 5),
  ('pudins', '192', 'Pudim Chocolate Branco com Calda de Morango Artesanal 1Kg', 'Edição especial de 1kg com chocolate branco nobre e calda de morango artesanal.', 42.00, 115.90, true, true, '19059090', 6),
  ('coxinha-de-morango', '269', 'Morango do Amor Cravejado', 'Brigadeiro de Ninho cremoso, morangos fresquinhos e chocolate nobre branco cravejado.', 8.50, 19.90, true, false, '18069000', 1),
  ('coxinha-de-morango', '164', 'Coxinha Chocolate Ao Leite', 'Morango selecionado envolvido em brigadeiro cremoso e cobertura de chocolate ao leite.', 4.95, 14.90, true, false, '18069000', 2),
  ('coxinha-de-morango', '162', 'Coxinha Ferrero', 'Morango fresco com brigadeiro gourmet, chocolate ao leite e amendoim torrado.', 4.95, 14.90, true, false, '18069000', 3),
  ('coxinha-de-morango', '163', 'Coxinha Ninho com Nutella', 'Morango fresco envolto em brigadeiro de Leite Ninho com creme de avelã.', 5.20, 14.90, true, false, '18069000', 4),
  ('cookies', '238', 'Cookies Nutella', 'Cookie artesanal crocante por fora, macio por dentro e recheado com Nutella.', 7.00, 16.90, true, false, '19053100', 1),
  ('copo-da-felicidade-com-pudim', '172', 'Copudim', 'Camadas generosas de creme, brownie, brigadeiro e um pudim inteiro no topo.', 9.50, 23.90, true, false, '19059090', 1),
  ('copos-da-felicidade', '174', 'Copo Danoninho', 'Mousse aerado de morango com brigadeiro branco e pedaços de chocolate.', 7.80, 20.90, true, false, '19059090', 1),
  ('copos-da-felicidade', '198', 'Copo Duplo Chocolate', 'Camadas intensas de brigadeiro ao leite, mousse de chocolate e brownie.', 8.10, 20.90, true, false, '19059090', 2),
  ('copos-da-felicidade', '175', 'Copo Maracujá', 'Equilíbrio perfeito entre mousse cítrico de maracujá e brigadeiro meio amargo.', 7.90, 20.90, true, false, '19059090', 3),
  ('copos-da-felicidade', '179', 'Copo Oreo', 'Creme de Ninho com pedaços crocantes de Oreo e brigadeiro cremoso.', 8.45, 20.90, true, false, '19059090', 4),
  ('copos-da-felicidade', '159', 'Duplo Ninho', 'Camadas extras de creme de Leite Ninho com chocolate branco e morangos.', 8.95, 22.90, true, false, '19059090', 5),
  ('bombom-no-pote', '215', 'Banoffe', 'Bananas caramelizadas, doce de leite artesanal, biscoito amanteigado e chantilly.', 6.50, 16.90, true, false, '19059090', 1),
  ('bombom-no-pote', '216', 'Bombom de Uva', 'Uvas verdes sem semente no creme branco suave com ganache de chocolate ao leite.', 6.95, 16.90, true, false, '19059090', 2),
  ('bolo-no-pote', '208', 'Bolo Ninho com Chocolate Branco', 'Massa fofinha molhadinha com recheio cremoso de Leite Ninho e chocolate branco.', 5.80, 15.90, true, false, '19059090', 1),
  ('bolo-no-pote', '209', 'Chocolatudo', 'Massa de cacau 50% bem molhadinha com duplo recheio de brigadeiro cremoso.', 5.90, 15.90, true, false, '19059090', 2),
  ('tortinha', '220', 'Tortinha de Limão', 'Base crocante amanteigada com mousse de limão Tahiti e cobertura suave.', 3.40, 8.90, true, false, '19059090', 1),
  ('bolo-caseiro', '232', 'Bolo Piscina Cenoura com Brigadeiro', 'Bolo caseiro fofinho de cenoura com piscina generosa de brigadeiro cremoso.', 17.45, 37.90, true, true, '19059090', 1),
  ('bolo-caseiro', '201', 'Bolo Caseirinho Chocolatudo', 'Bolo caseiro artesanal de chocolate com cobertura cremosa (sazonal).', 17.45, 37.90, false, true, '19059090', 2),
  ('coxinhas-salgadas-recheadas', '311', 'Combo 10% Off — Coxinha Frango Catupiry + Pudim 120g + Coca-Cola 200ml', 'Combo completo com salgado artesanal, sobremesa clássica e refrigerante.', 15.00, 31.50, true, false, '19059090', 1),
  ('coxinhas-salgadas-recheadas', '309', 'Coxinha de Costela com Cream Cheese', 'Massa dourada crocante recheada com costela desfiada e cream cheese.', 8.00, 17.90, true, false, '19059090', 2),
  ('coxinhas-salgadas-recheadas', '308', 'Coxinha de Frango com Requeijão Catupiry', 'Frango desfiado bem temperado com autêntico requeijão cremoso Catupiry.', 7.00, 15.90, true, false, '19059090', 3),
  ('brownie-recheado', '256', 'Brownie Brigadeiro Chocolate', 'Brownie molhadinho de casquinha crocante com camada generosa de brigadeiro.', 5.80, 13.90, true, false, '19059090', 1),
  ('geladao-gourmet', '187', 'Coco com Abacaxi', 'Geladão gourmet cremoso com pedaços de abacaxi cozido e coco fresco.', 5.00, 10.00, true, false, '21050010', 1),
  ('geladao-gourmet', '286', 'Geladão Pudim', 'Geladão gourmet sabor pudim tradicional com calda caramelizada.', 5.00, 10.00, false, false, '21050010', 2),
  ('bebidas', '401', 'Água s/ Gás 500ml', 'Garrafa 500ml bem gelada.', 1.50, 4.00, true, false, '22011000', 1),
  ('bebidas', '402', 'Água c/ Gás 500ml', 'Garrafa 500ml bem gelada.', 1.80, 4.50, true, false, '22011000', 2),
  ('bebidas', '403', 'Coca-Cola 200ml', 'Garrafa pet mini 200ml gelada.', 1.90, 3.50, true, false, '22021000', 3),
  ('bebidas', '404', 'Coca-Cola 350ml', 'Lata 350ml gelada.', 3.20, 6.00, true, false, '22021000', 4),
  ('bebidas', '405', 'Guaraviton 500ml', 'Bebida mista sabor guaraná 500ml.', 3.10, 6.00, true, false, '22021000', 5)
) as v(cat_slug, pdv_code, name, description, cost_price, sale_price, is_active, allow_scheduling, ncm, sort_order)
join public.categories c on c.slug = v.cat_slug
on conflict do nothing;

insert into public.delivery_distance_tiers (label, min_km, max_km, fee, estimated_minutes, active) values
  ('Até 2 km (Monte Castelo / Centro)', 0, 2.0, 5.00, 25, true),
  ('De 2 a 4 km', 2.01, 4.0, 8.00, 35, true),
  ('De 4 a 7 km', 4.01, 7.0, 11.00, 50, true),
  ('De 7 a 10 km', 7.01, 10.0, 15.00, 70, true)
on conflict do nothing;

insert into public.delivery_neighborhoods (neighborhood, city, fee, estimated_minutes, active) values
  ('Monte Castelo', 'Volta Redonda', 4.00, 25, true),
  ('Sessenta', 'Volta Redonda', 6.00, 30, true),
  ('Vila Santa Cecília', 'Volta Redonda', 8.00, 40, true),
  ('Aterrado', 'Volta Redonda', 7.00, 35, true),
  ('Laranjal', 'Volta Redonda', 7.00, 35, true),
  ('Retiro', 'Volta Redonda', 10.00, 50, true),
  ('Parque Vitória', 'Volta Redonda', 11.00, 55, true)
on conflict do nothing;

insert into public.scheduling_campaigns (
  name, slug, active, start_date, end_date, available_slots_json, max_orders_per_day, deposit_percent
) values (
  'Encomendas de Natal 2026',
  'natal-2026',
  true,
  '2026-12-10',
  '2026-12-25',
  '["10:00 - 12:00", "13:00 - 16:00", "16:30 - 19:00"]'::jsonb,
  40,
  50
)
on conflict (slug) do nothing;

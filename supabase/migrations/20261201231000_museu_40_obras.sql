-- Novas reproduções fornecidas pelo organizador. Metadados oriundos dos nomes dos arquivos.
insert into public.gallery_artworks(id,title,artist,year_label,image_url,position,active)
values
('obra-29','A Noiva Judia','Rembrandt van Rijn','1666','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-29.jpg',29,true),
('obra-30','Autorretrato com Isabela Brandt','Rubens','1609','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-30.jpg',30,true),
('obra-31','The Kiss','Gustav Klimt','1908','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-31.jpg',31,true),
('obra-32','L’Anniversaire','Marc Chagall','1915','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-32.jpg',32,true),
('obra-33','Les amants','René Magritte','1928','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-33.jpg',33,true),
('obra-34','O Violeiro','Almeida Júnior','1899','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-34.jpg',34,true),
('obra-35','O Beijo','Francesco Hayez','1859','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-35.jpg',35,true),
('obra-36','Dança no Campo','Pierre-Auguste Renoir','1883','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-36.jpg',36,true),
('obra-37','The Promenade','Pierre-Auguste Renoir','1870','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-37.jpg',37,true),
('obra-38','Elegant Couple in Interior (Cena Galante)','Pio Ricci','','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-38.jpg',38,true),
('obra-39','O casal Sisley','Pierre-Auguste Renoir','1868','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-39.jpg',39,true),
('obra-40','Dança em Bougival','Pierre-Auguste Renoir','1883','https://raw.githubusercontent.com/2026101692-blip/TIC-s/main/assets/obras/obra-40.jpg',40,true)
on conflict (id) do nothing;

-- Mantém o padrão da galeria livre; o questionário de cinco questões da oficina é independente.
insert into public.gallery_questions(artwork_id,prompt,options,multiple,position,active)
select w.id,q.prompt,q.options,q.multiple,q.position,true
from public.gallery_artworks w
cross join public.gallery_questions q
where w.id in ('obra-29','obra-30','obra-31','obra-32','obra-33','obra-34','obra-35','obra-36','obra-37','obra-38','obra-39','obra-40')
  and q.artwork_id='obra-01' and q.active
  and not exists(select 1 from public.gallery_questions old where old.artwork_id=w.id and old.position=q.position);

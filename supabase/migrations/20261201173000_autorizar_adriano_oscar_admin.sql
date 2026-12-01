-- Acesso administrativo ao Museu de Percepções e painel do apresentador.
-- O cadastro e a confirmação dos e-mails continuam a cargo dos próprios usuários.
-- A inclusão no cadastro de e-mails autorizados não cria contas ou senhas.
insert into private_museum.admin_email_allowlist (email) values
  ('adrianosp.pedroso@gmail.com'),
  ('oscar@bott.com.br')
on conflict (email) do nothing;

-- ============================================
-- STEP 2: Run this AFTER 001_tables.sql succeeds
-- Enables RLS, creates policies, helper functions, triggers
-- ============================================

-- Enable RLS on all tables
ALTER TABLE societies ENABLE ROW LEVEL SECURITY;
ALTER TABLE society_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE committee_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE monthly_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE key_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_share_amount ENABLE ROW LEVEL SECURITY;

-- Helper functions
CREATE OR REPLACE FUNCTION user_belongs_to_society(p_society_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM society_members WHERE society_id = p_society_id AND user_id = auth.uid());
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION user_is_admin(p_society_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM society_members WHERE society_id = p_society_id AND user_id = auth.uid() AND role = 'admin');
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

-- Societies
CREATE POLICY "View own societies" ON societies FOR SELECT USING (user_belongs_to_society(id));
CREATE POLICY "Create society" ON societies FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Admin update society" ON societies FOR UPDATE USING (user_is_admin(id));

-- Society members: allows creator to add themselves as admin
CREATE POLICY "View memberships" ON society_members FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Insert membership" ON society_members FOR INSERT WITH CHECK (
  auth.uid() = user_id AND society_id IN (SELECT id FROM societies WHERE created_by = auth.uid())
);
CREATE POLICY "Admin update memberships" ON society_members FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete memberships" ON society_members FOR DELETE USING (user_is_admin(society_id));

-- Committee roles
CREATE POLICY "View roles" ON committee_roles FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert roles" ON committee_roles FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update roles" ON committee_roles FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete roles" ON committee_roles FOR DELETE USING (user_is_admin(society_id));

-- Members
CREATE POLICY "View members" ON members FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert members" ON members FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update members" ON members FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete members" ON members FOR DELETE USING (user_is_admin(society_id));

-- Loan details
CREATE POLICY "View loans" ON loan_details FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert loans" ON loan_details FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update loans" ON loan_details FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete loans" ON loan_details FOR DELETE USING (user_is_admin(society_id));

-- Monthly data
CREATE POLICY "View monthly data" ON monthly_data FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert monthly data" ON monthly_data FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update monthly data" ON monthly_data FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete monthly data" ON monthly_data FOR DELETE USING (user_is_admin(society_id));

-- Expenses
CREATE POLICY "View expenses" ON expenses FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert expenses" ON expenses FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update expenses" ON expenses FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete expenses" ON expenses FOR DELETE USING (user_is_admin(society_id));

-- Events
CREATE POLICY "View events" ON events FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert events" ON events FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update events" ON events FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete events" ON events FOR DELETE USING (user_is_admin(society_id));

-- Documents
CREATE POLICY "View documents" ON documents FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert documents" ON documents FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update documents" ON documents FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete documents" ON documents FOR DELETE USING (user_is_admin(society_id));

-- Key members
CREATE POLICY "View key members" ON key_members FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert key members" ON key_members FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update key members" ON key_members FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete key members" ON key_members FOR DELETE USING (user_is_admin(society_id));

-- Settings
CREATE POLICY "View settings" ON settings FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert settings" ON settings FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update settings" ON settings FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete settings" ON settings FOR DELETE USING (user_is_admin(society_id));

-- Member share amount
CREATE POLICY "View share amounts" ON member_share_amount FOR SELECT USING (user_belongs_to_society(society_id));
CREATE POLICY "Admin insert share amounts" ON member_share_amount FOR INSERT WITH CHECK (user_is_admin(society_id));
CREATE POLICY "Admin update share amounts" ON member_share_amount FOR UPDATE USING (user_is_admin(society_id));
CREATE POLICY "Admin delete share amounts" ON member_share_amount FOR DELETE USING (user_is_admin(society_id));

-- Timestamp triggers
CREATE OR REPLACE FUNCTION update_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER societies_updated_at BEFORE UPDATE ON societies FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE OR REPLACE TRIGGER members_updated_at BEFORE UPDATE ON members FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE OR REPLACE TRIGGER loan_details_updated_at BEFORE UPDATE ON loan_details FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE OR REPLACE TRIGGER monthly_data_updated_at BEFORE UPDATE ON monthly_data FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE OR REPLACE TRIGGER expenses_updated_at BEFORE UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE OR REPLACE TRIGGER settings_updated_at BEFORE UPDATE ON settings FOR EACH ROW EXECUTE FUNCTION update_updated_at();

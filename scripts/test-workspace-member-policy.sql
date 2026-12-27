-- The direct workspace_members INSERT policy was removed by the production-applied
-- invite-only migration. Run after that migration and after schema snapshot reapplication.
DO $assert$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'workspace_members'
          AND policyname = 'Owners can add members'
    ) THEN
        RAISE EXCEPTION 'direct workspace-member INSERT policy must remain removed';
    END IF;
END;
$assert$;

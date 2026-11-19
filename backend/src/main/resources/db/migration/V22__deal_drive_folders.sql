-- One Drive subfolder per checklist document inside a deal's folder
-- (deals.drive_folder_id). A file landing in a subfolder marks that
-- document received for the deal's customer.
CREATE TABLE deal_drive_folders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    deal_id UUID NOT NULL
        REFERENCES deals(id),

    checklist_item_id UUID NOT NULL
        REFERENCES doc_checklist_items(id),

    drive_folder_id TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (deal_id, checklist_item_id)
);

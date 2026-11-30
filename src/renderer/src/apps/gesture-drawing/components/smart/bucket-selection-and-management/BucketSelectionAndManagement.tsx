import Button from '@renderer/shared/components/ui/button/Button';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Upload } from 'react-bootstrap-icons';
import {
  Bucket,
  getBucketNameFromBucket,
  isValidBucketStructure,
} from '@renderer/apps/gesture-drawing/models/bucket';
import CreatableSelectField from '../creatable-select-field/creatable-select-field';
import { useAppContext } from '@renderer/apps/gesture-drawing/context-providers/app-context';
import { UserConfiguration } from '@renderer/apps/gesture-drawing/models/userConfiguration';
import ModalLayout from '@renderer/shared/components/layout/modal/ModalLayout';
import TextField from '../text-field/text-field';
import DragAndDropArea from '../drag-and-drop-area/DragAndDropArea';
import { capitalizeFirstLetter } from '@renderer/shared/helpers/utils';
import { ImageData } from '@renderer/apps/gesture-drawing/models/imageData';

interface BucketSelectionAndManagementProps {
  userConfiguration: UserConfiguration;
  onChange?: (userConfiguration: UserConfiguration) => void;
}
const BucketSelectionAndManagement: React.FC<BucketSelectionAndManagementProps> = ({
  userConfiguration,
  onChange,
}) => {
  const { buckets, saveBucket, deleteBucket } = useAppContext();
  const [bucketOptions, setBucketOptions] = useState<{ label: string; value: Bucket }[]>([]);

  useEffect(() => {
    const removableBuckets = buckets.filter((bucket) => bucket.isRemovable);
    const nonRemovableBuckets = buckets.filter((bucket) => !bucket.isRemovable);
    const allBuckets = [...nonRemovableBuckets, ...removableBuckets];

    const options = allBuckets.map((bucket) => ({
      label: getBucketNameFromBucket(bucket),
      value: bucket,
    }));
    setBucketOptions(options);
  }, [buckets]);

  const onChangeBucket = (bucket: Bucket): void => {
    const newConfiguration: UserConfiguration = {
      ...userConfiguration,
      bucketSelected: bucket,
      folderSelected: undefined,
    };
    onChange?.(newConfiguration);
  };

  const [editingBucket, setEditingBucket] = React.useState<Bucket | null>(null);

  const onEditBucket = (bucket: Bucket): void => {
    console.log('Attempting to delete bucket: ', bucket);
    if (!bucket.isRemovable) return;
    setEditingBucket(bucket);
  };

  const onCreateNewBucket = (bucketName: string): void => {
    const newBucket: Bucket = {
      ...new Bucket(),
      id: crypto.randomUUID(),
      name: bucketName,
    };
    setEditingBucket(newBucket);
  };

  const onDeleteBucket = (bucket: Bucket): void => {
    if (!bucket.isRemovable) return;
    deleteBucket(bucket);
    setEditingBucket(null);

    if (userConfiguration.bucketSelected?.id === bucket.id) {
      const newConfiguration: UserConfiguration = {
        ...userConfiguration,
        bucketSelected: undefined,
      };
      onChange?.(newConfiguration);
    }
  };

  const onChangeEditingBucketProperty = (property: string, value: string | ImageData[]): void => {
    if (!editingBucket) return;

    const updatedSession = {
      ...editingBucket,
      [property]: value,
    };
    setEditingBucket(updatedSession);
  };

  const onDownloadBucket = (bucket: Bucket): void => {
    // Images dropped on Android only live in this device's storage (no URL), so they
    // are left out to keep the exported JSON a simple list of URLs.
    const exportableImages = bucket.images.filter((image) => !image.blobId);
    const skippedImagesCount = bucket.images.length - exportableImages.length;
    if (skippedImagesCount > 0) {
      window.alert(
        `${skippedImagesCount} image(s) dropped on Android are stored only on this device and won't be included in the exported bucket.`
      );
    }

    const json = JSON.stringify({ ...bucket, images: exportableImages }, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${bucket.name || 'bucket'}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    URL.revokeObjectURL(url);
  };

  const onImportBucket = (): void => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async (): Promise<void> => {
      const file = input.files?.[0];
      if (!file) return;

      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (isValidBucketStructure(parsed)) {
          console.log('Imported JSON matches the Bucket structure', parsed);
          setEditingBucket(parsed);
        } else {
          console.log('Imported JSON does not match the Bucket structure', parsed);
        }
      } catch (error) {
        console.log('Imported file is not valid JSON', error);
      }
    };
    input.click();
  };

  const onCloseEditingBucket = (): void => {
    // TODO: confirm modal?
    setEditingBucket(null);
  };

  const onSaveEditingSession = (): void => {
    if (!editingBucket) return;

    saveBucket(editingBucket);
    onChangeBucket(editingBucket);
    setEditingBucket(null);
  };

  return (
    <div className="flex flex-col items-start justify-start gap-3">
      <CreatableSelectField
        label="Or select a bucket"
        labelClassName="text-gray-100 text-sm"
        options={bucketOptions}
        selectedOption={
          userConfiguration.bucketSelected
            ? {
                label: getBucketNameFromBucket(userConfiguration.bucketSelected),
                value: userConfiguration.bucketSelected,
              }
            : undefined
        }
        onChange={(option) => {
          onChangeBucket(option?.value as Bucket);
        }}
        isClearable={false}
        placeholder="Select bucket..."
        onCreateNewOption={onCreateNewBucket}
        onOptionDelete={(option) => onDeleteBucket(option?.value as Bucket)}
        onOptionEdit={(option) => onEditBucket(option?.value as Bucket)}
        onOptionDownload={(option) => onDownloadBucket(option?.value as Bucket)}
      />
      {userConfiguration.bucketSelected && (
        <div className="flex w-full items-center justify-start gap-2 truncate rounded-md border border-gray-300/20 px-3 py-2 text-gray-400">
          <span>{capitalizeFirstLetter(userConfiguration.bucketSelected.name)}</span>
          <i className="text-xs">({userConfiguration.bucketSelected.images.length} images)</i>
        </div>
      )}
      <button
        type="button"
        className="flex w-full cursor-pointer items-center justify-center rounded-md border border-gray-300/20 bg-gray-900 p-2 text-gray-300 transition-all duration-200 ease-in-out hover:bg-gray-700 hover:text-gray-100"
        onClick={onImportBucket}
      >
        <Upload className="h-5 w-5 text-gray-500 dark:text-gray-300" />
        <p className="mb-1 pl-2 text-sm dark:text-gray-400">
          <span className="font-semibold">Import bucket</span>
        </p>
      </button>

      {/* Bucket modal */}
      {editingBucket &&
        createPortal(
          <ModalLayout
            modalTitle={`New bucket (${editingBucket.name})`}
            onClose={onCloseEditingBucket}
          >
            <section className="flex w-full flex-1 flex-col overflow-hidden">
              <main className="flex h-full flex-col justify-between overflow-hidden">
                <div className="flex flex-none py-3">
                  <TextField
                    id="bucketName"
                    label="Bucket name"
                    value={editingBucket?.name ?? ''}
                    onChange={(value) => onChangeEditingBucketProperty('name', value)}
                  />
                </div>
                <section className="flex flex-1 flex-col items-start justify-start gap-2 overflow-hidden">
                  <h1 className="flex w-full flex-none font-bold">Images</h1>
                  <div className="flex w-full flex-1 overflow-hidden">
                    <DragAndDropArea
                      initialImages={editingBucket?.images ?? []}
                      onChange={(value) =>
                        onChangeEditingBucketProperty('images', value as ImageData[])
                      }
                    />
                  </div>
                </section>
              </main>
              <footer className="pt-5">
                <ul className="flex items-center justify-end gap-3">
                  <li>
                    <Button
                      label="Cancel"
                      variant="secondary"
                      onClick={onCloseEditingBucket}
                    ></Button>
                  </li>
                  <li>
                    <Button label="Save" onClick={onSaveEditingSession}></Button>
                  </li>
                </ul>
              </footer>
            </section>
          </ModalLayout>,
          document.body
        )}
    </div>
  );
};

export default BucketSelectionAndManagement;

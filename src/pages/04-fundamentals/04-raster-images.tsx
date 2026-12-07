import React from 'react';
import { Text } from '@react-pdf/renderer';
import { styles } from '../../styles/shared';
import { ContentPage, SectionHeading, CodeBlock, WarningBox } from '../../components';

const Page: React.FC = () => (
  <ContentPage sectionTitle="Fundamentals" wrap={false}>
    <SectionHeading>Images</SectionHeading>
    <Text style={styles.body}>
      Image renders PNG, JPG, and base64 data URIs – but not SVG files (use the Svg component for those). Without explicit dimensions, the layout engine sizes an image using its aspect ratio and available space, which can produce an unexpected result.
    </Text>
    <CodeBlock language="tsx">{`// Set both dimensions and choose how the image fits
<Image src="/assets/photo.jpg"
  style={{ width: '100%', height: 200, objectFit: 'cover' }} />

// Authenticated URLs: pass a source object with headers
<Image source={{
  uri: 'https://api.example.com/image/123',
  method: 'GET',
  headers: { Authorization: 'Bearer <token>' },
}} style={{ width: 200, height: 100, objectFit: 'cover' }} />`}</CodeBlock>
    <WarningBox label="Size every image">
      Set width and height on each Image to control its space, and prefer PNG for anything that needs transparency.
    </WarningBox>
  </ContentPage>
);

export default Page;
